package app.latticelite;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

final class Engine {
    static { System.loadLibrary("lattice"); }

    private final ByteArrayOutputStream output = new ByteArrayOutputStream();
    private final Consumer<String> onText;
    volatile boolean cancelled;

    Engine(Consumer<String> onText) { this.onText = onText; }
    static native void release();
    private native void infer(byte[] path, byte[][] prompts, int threads);
    private boolean stopped() { return cancelled; }

    private void accept(byte[] piece) {
        output.write(piece, 0, piece.length);
        String text = new String(output.toByteArray(), StandardCharsets.UTF_8);
        // SentencePiece can split one UTF-8 character across multiple tokens.
        if (!text.endsWith("\uFFFD") && !cancelled) onText.accept(text);
    }

    static String quote(String input) {
        return input.replace("<start_of_turn>", "‹start_of_turn›")
            .replace("<end_of_turn>", "‹end_of_turn›").replace("<bos>", "‹bos›")
            .replace("<eos>", "‹eos›").replace("<pad>", "‹pad›");
    }

    // Gemma folds the system message into the first user turn.
    void run(String path, String system, List<String> turns, int threads) {
        List<byte[]> prompts = new ArrayList<>();
        for (int i = 0; i < turns.size(); i++) {
            if (!turns.get(i).startsWith("user\n")) continue;
            StringBuilder prompt = new StringBuilder("<start_of_turn>user\n").append(quote(system))
                .append("\n\n").append(turns.get(i).substring(5)).append("<end_of_turn>\n");
            for (int j = i + 1; j < turns.size(); j++)
                prompt.append("<start_of_turn>").append(turns.get(j)).append("<end_of_turn>\n");
            prompt.append("<start_of_turn>model\n");
            prompts.add(prompt.toString().getBytes(StandardCharsets.UTF_8));
        }
        infer(path.getBytes(StandardCharsets.UTF_8), prompts.toArray(new byte[0][]), threads);
    }
}
