# Lattice Lite for Android

The app bundles the React chat interface in an Android WebView. The WebView can load only packaged assets. Java manages downloads in private storage. A native ARM64 llama.cpp library runs Gemma on CPU. Chat transcripts and saved notes use the app's local WebView storage. Uninstalling the app or clearing its data removes local files and memory.

## Model choice

The app recommends the largest model that meets all thresholds below. Actual speed, memory pressure and thermal limits vary by device. The app reserves 350 MiB of free storage beyond the remaining download. A low-memory warning blocks new model loads. Android Go devices flagged as low RAM are limited to 270M.

| Model | Min total RAM (MiB) | Min available (MiB) | CPU cores |
| --- | ---: | ---: | ---: |
| 270M | 1800 | 650 | 1 |
| 1B | 3500 | 1450 | 4 |
| 4B | 7100 | 3850 | 6 |

Use the refresh icon after freeing memory. Interrupted downloads use HTTP ranges when available. The app checks byte length and SHA-256 against pinned revisions before moving files into place. Context is 4096 tokens with up to 512 tokens per response. Each request builds its context from saved memory and recent conversation. It discards the oldest turns first.

## Build a signed APK

Use Linux x86-64, Node.js 24, a JDK 21, Android SDK platform 35, Android build-tools 35.0.0, NDK r27d, CMake 3.22 or newer, Ninja, Python 3, and zip. The following commands run from the repository root. Set your local SDK paths as needed.

```sh
npm ci
export ANDROID_JAR="$ANDROID_HOME/platforms/android-35/android.jar"
export BUILD_TOOLS="$ANDROID_HOME/build-tools/35.0.0"
export ANDROID_NDK_HOME="$ANDROID_HOME/ndk/27.3.13750724"
mkdir -p android/build
curl -fL https://codeload.github.com/ggml-org/llama.cpp/tar.gz/refs/tags/b7300 -o android/build/llama.tar.gz
echo '6a026c820b2b7d833cacd0d62aebb2c4dadfc83ea7e4f0e399379534dd068718  android/build/llama.tar.gz' | sha256sum -c -
tar xzf android/build/llama.tar.gz -C android/build
export LLAMA_DIR="$PWD/android/build/llama.cpp-b7300"
android/compile-native.sh
```

Use your own signing key. Store the key and password securely outside the repository. Future updates require the same key and a higher version code. Generate a key once if needed.

```sh
export KEYSTORE="$HOME/lattice-lite.jks"
keytool -genkeypair -keystore "$KEYSTORE" -alias lattice-lite -keyalg RSA -keysize 3072 -validity 10000
read -rs -p 'Signing password ' KEY_PASS
export KEY_PASS
android/package.sh
unset KEY_PASS
```

The output is `android/build/Lattice-Lite.apk`. The packaging script checks the signature and 16 KiB zip alignment. To install with Android platform tools on an authorized phone, run `adb install -r android/build/Lattice-Lite.apk`.

## Tests

Run `npm test` and `npm run test:e2e` as described in the main README. The mobile UI test simulates the native bridge. To test the Java device thresholds and run the same JNI inference code on Linux with a local Gemma 3 instruction-tuned GGUF, set `JAVA_HOME` and `GEMMA_PATH` and run

```sh
cmake -S android/native -B android/build/host -G Ninja -DCMAKE_BUILD_TYPE=Release -DLLAMA_DIR="$LLAMA_DIR"
cmake --build android/build/host --target lattice -j 2
javac --release 11 -d android/build/classes android/src/app/latticelite/{Engine,Variant}.java android/tests/Smoke.java
java -Djava.library.path=android/build/host -cp android/build/classes app.latticelite.Smoke "$GEMMA_PATH"
```

## Model terms

Gemma is provided under and subject to the [Gemma Terms of Use](https://gemma.ai/resources/terms/), including section 3.2 and the [Prohibited Use Policy](https://gemma.ai/resources/prohibited-use/). The APK includes the notice and terms. The model weights are separate downloads from Unsloth’s public Gemma 3 GGUF repositories. The native runtime is [llama.cpp b7300](https://github.com/ggml-org/llama.cpp/tree/b7300), licensed under MIT.
