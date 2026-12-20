#include <jni.h>
#include "llama.h"
#include <algorithm>
#include <memory>
#include <mutex>
#include <stdexcept>
#include <string>
#include <vector>

namespace {
using Tokens = std::vector<llama_token>;
std::mutex guard;
std::unique_ptr<llama_model, decltype(&llama_model_free)> model(nullptr, llama_model_free);
std::string current;

std::string bytes(JNIEnv *env, jbyteArray input) {
    std::string text(env->GetArrayLength(input), '\0');
    env->GetByteArrayRegion(input, 0, text.size(), reinterpret_cast<jbyte *>(text.data()));
    return text;
}

Tokens encode(const llama_vocab *vocab, const std::string &text) {
    Tokens result(text.size() + 8);
    const int n = llama_tokenize(vocab, text.data(), text.size(), result.data(), result.size(), true, true);
    if (n <= 0) throw std::runtime_error("Could not read the prompt.");
    result.resize(n);
    return result;
}
}

extern "C" JNIEXPORT void JNICALL
Java_app_latticelite_Engine_release(JNIEnv *, jclass) {
    std::lock_guard<std::mutex> lock(guard);
    model.reset();
    current.clear();
}

extern "C" JNIEXPORT void JNICALL
Java_app_latticelite_Engine_infer(JNIEnv *env, jobject sink, jbyteArray filename,
                                  jobjectArray prompts, jint threads) {
    std::lock_guard<std::mutex> lock(guard);
    try {
        static const bool ready = [] { llama_backend_init(); return true; }();
        (void) ready;
        auto cls = env->GetObjectClass(sink);
        auto stopped = env->GetMethodID(cls, "stopped", "()Z");
        auto deliver = env->GetMethodID(cls, "accept", "([B)V");
        const auto path = bytes(env, filename);
        if (!model || current != path) {
            model.reset();
            auto params = llama_model_default_params();
            params.n_gpu_layers = 0;
            params.use_mmap = true;
            model.reset(llama_model_load_from_file(path.c_str(), params));
            if (!model) throw std::runtime_error("Gemma could not load. Try a smaller model.");
            current = path;
        }
        if (env->CallBooleanMethod(sink, stopped)) return;

        const auto *vocab = llama_model_get_vocab(model.get());
        const int window = 4096;
        const int limit = 512;
        // Keep identity, deliberate memories and the current question even when old turns roll off.
        Tokens tokens;
        for (int i = 0; i < env->GetArrayLength(prompts); ++i) {
            auto prompt = static_cast<jbyteArray>(env->GetObjectArrayElement(prompts, i));
            tokens = encode(vocab, bytes(env, prompt));
            env->DeleteLocalRef(prompt);
            if (tokens.size() <= window - limit) break;
        }
        if (tokens.empty() || tokens.size() > window - limit)
            throw std::runtime_error("Message and memory exceed the context window. Shorten the message or memory.");

        auto cp = llama_context_default_params();
        cp.n_ctx = window;
        cp.n_batch = cp.n_ubatch = 128;
        cp.n_threads = cp.n_threads_batch = std::clamp<int>(threads, 1, 4);
        std::unique_ptr<llama_context, decltype(&llama_free)> ctx(
            llama_init_from_model(model.get(), cp), llama_free);
        if (!ctx) throw std::runtime_error("Insufficient memory. Close other apps or choose a smaller model.");

        for (size_t i = 0; i < tokens.size(); i += cp.n_batch) {
            if (env->CallBooleanMethod(sink, stopped)) return;
            int count = std::min<size_t>(cp.n_batch, tokens.size() - i);
            if (llama_decode(ctx.get(), llama_batch_get_one(tokens.data() + i, count)))
                throw std::runtime_error("Unable to process this message.");
        }
        std::unique_ptr<llama_sampler, decltype(&llama_sampler_free)> sampler(
            llama_sampler_chain_init(llama_sampler_chain_default_params()), llama_sampler_free);
        llama_sampler_chain_add(sampler.get(), llama_sampler_init_penalties(64, 1.08f, 0, 0));
        llama_sampler_chain_add(sampler.get(), llama_sampler_init_top_k(40));
        llama_sampler_chain_add(sampler.get(), llama_sampler_init_top_p(.92f, 1));
        llama_sampler_chain_add(sampler.get(), llama_sampler_init_temp(.65f));
        llama_sampler_chain_add(sampler.get(), llama_sampler_init_dist(LLAMA_DEFAULT_SEED));
        for (int i = 0; i < limit && !env->CallBooleanMethod(sink, stopped); ++i) {
            llama_token tok = llama_sampler_sample(sampler.get(), ctx.get(), -1);
            if (llama_vocab_is_eog(vocab, tok)) break;
            char buf[8192];
            int n = llama_token_to_piece(vocab, tok, buf, sizeof(buf), 0, false);
            if (n < 0) throw std::runtime_error("Unable to decode the reply.");
            if (n) {
                auto piece = env->NewByteArray(n);
                if (!piece) return;
                env->SetByteArrayRegion(piece, 0, n, reinterpret_cast<const jbyte *>(buf));
                env->CallVoidMethod(sink, deliver, piece);
                env->DeleteLocalRef(piece);
                if (env->ExceptionCheck()) return;
            }
            if (llama_decode(ctx.get(), llama_batch_get_one(&tok, 1)))
                throw std::runtime_error("Gemma stopped unexpectedly. Try a shorter question.");
        }
    } catch (const std::exception &err) {
        env->ThrowNew(env->FindClass("java/lang/IllegalStateException"), err.what());
    }
}
