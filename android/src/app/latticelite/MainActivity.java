package app.latticelite;

import android.app.Activity;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
    private static final String ROOT = "https://appassets.androidplatform.net/";
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private WebView page;
    private Store store;
    private volatile Engine generating;
    private ValueCallback<Uri[]> chooser;
    private String backup;
    private boolean dark;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        store = new Store(this);
        page = new WebView(this);
        android.widget.FrameLayout root = new android.widget.FrameLayout(this);
        root.addView(page);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets edges = insets.getInsets(WindowInsets.Type.systemBars() |
                    WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        WebSettings settings = page.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        page.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (url.startsWith(ROOT)) {
                    String path = request.getUrl().getPath().substring(1);
                    if (path.matches("(index.html|mark.svg|assets/[a-zA-Z0-9_.-]+)")) {
                        String mime = path.endsWith(".html") ? "text/html" : path.endsWith(".css") ?
                            "text/css" : path.endsWith(".js") ? "application/javascript" :
                            path.endsWith(".svg") ? "image/svg+xml" : "font/woff2";
                        try {
                            WebResourceResponse res = new WebResourceResponse(mime, "utf-8", getAssets().open(path));
                            res.setResponseHeaders(Collections.singletonMap("Content-Security-Policy",
                                "default-src 'self'; connect-src 'none'; object-src 'none'; frame-src 'none'; " +
                                "base-uri 'none'; form-action 'none'; style-src 'self' 'unsafe-inline'"));
                            return res;
                        } catch (IOException ignored) {}
                    }
                }
                return new WebResourceResponse("text/plain", "utf-8", null);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (request.isForMainFrame() && request.hasGesture() && "https".equals(uri.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (ActivityNotFoundException ignored) {}
                }
                return true;
            }
        });
        page.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView web, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = callback;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*")
                        .addCategory(Intent.CATEGORY_OPENABLE), 20);
                } catch (ActivityNotFoundException e) {
                    chooser.onReceiveValue(null);
                    chooser = null;
                }
                return true;
            }
        });
        page.addJavascriptInterface(new Bridge(), "LatticeAndroid");
        page.loadUrl(ROOT + "index.html");
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (uri != null && !"content".equals(uri.getScheme())) uri = null;
        if (request == 20 && chooser != null) {
            chooser.onReceiveValue(uri == null ? null : new Uri[]{uri});
            chooser = null;
        } else if (request == 21 && backup != null) {
            if (uri != null) {
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    out.write(backup.getBytes(StandardCharsets.UTF_8));
                    Toast.makeText(this, "Home exported", Toast.LENGTH_SHORT).show();
                } catch (Exception e) {
                    Toast.makeText(this, "Could not save backup", Toast.LENGTH_LONG).show();
                }
            }
            backup = null;
        }
    }

    private void event(String type, String value) {
        runOnUiThread(() -> {
            if (!isDestroyed()) page.evaluateJavascript("window.latticeReply?.(" +
                JSONObject.quote(type) + "," + JSONObject.quote(value) + ")", null);
        });
    }

    public final class Bridge {
        @JavascriptInterface public String state() throws JSONException { return store.state(); }

        @JavascriptInterface public String choose(String id) {
            Variant v = Variant.valueOf(id);
            if (Transfer.running != null || generating != null) return "Finish the current task first.";
            String reason = store.check(v, store.memory(), store.folder.getUsableSpace());
            if (!reason.isEmpty()) return reason;
            Transfer.error = "";
            if (store.ready(v)) store.select(v);
            else {
                try {
                    startForegroundService(new Intent(MainActivity.this, Transfer.class).putExtra("variant", id));
                } catch (RuntimeException e) { return "Open the app in the foreground and retry."; }
            }
            return "";
        }

        @JavascriptInterface public void pause() { Transfer.paused = true; }

        @JavascriptInterface public void remove(String id) {
            if (Transfer.running != null || generating != null) return;
            Variant v = Variant.valueOf(id);
            if (v == store.current()) store.prefs.edit().remove("active").apply();
            store.part(v).delete();
            store.file(v).delete();
            Transfer.error = "";
            worker.execute(Engine::release);
        }

        @JavascriptInterface public void generate(String json) {
            Variant v = store.current();
            if (v == null) { event("error", "Select an installed model in Settings."); return; }
            if (generating != null) return;
            Engine engine = new Engine(text -> event("text", text));
            generating = engine;
            worker.execute(() -> {
                String error = "";
                try {
                    JSONArray messages = new JSONArray(json);
                    List<String> turns = new ArrayList<>();
                    for (int i = 1; i < messages.length(); i++) {
                        JSONObject msg = messages.getJSONObject(i);
                        String role = msg.getString("role").equals("user") ? "user" : "model";
                        turns.add(role + "\n" + Engine.quote(msg.getString("content")));
                    }
                    if (store.memory().lowMemory)
                        throw new IllegalStateException("Memory is low. Close other apps or select a smaller Gemma.");
                    engine.run(store.file(v).getPath(), messages.getJSONObject(0).getString("content"),
                            turns, Math.max(1, store.cores / 2));
                } catch (Exception e) { error = e.getMessage() == null ? "Unable to run Gemma." : e.getMessage(); }
                finally {
                    generating = null;
                    event(error.isEmpty() ? "done" : "error", error);
                }
            });
        }
        @JavascriptInterface public void stop() {
            Engine e = generating;
            if (e != null) e.cancelled = true;
        }
        @JavascriptInterface public void exportHome(String contents) {
            runOnUiThread(() -> {
                backup = contents;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("application/json")
                        .putExtra(Intent.EXTRA_TITLE, "lattice-home.json"), 21);
                } catch (ActivityNotFoundException e) {
                    backup = null;
                    Toast.makeText(MainActivity.this, "No file picker available", Toast.LENGTH_LONG).show();
                }
            });
        }
        @JavascriptInterface public void theme(boolean night) {
            runOnUiThread(() -> {
                dark = night;
                int color = dark ? Color.rgb(25,25,33) : Color.WHITE;
                ((View)page.getParent()).setBackgroundColor(color);
                page.setBackgroundColor(color);
                getWindow().setStatusBarColor(color);
                getWindow().setNavigationBarColor(color);
                getWindow().getDecorView().setSystemUiVisibility(night ? 0 :
                    View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
            });
        }
    }

    @Override public void onBackPressed() {
        page.evaluateJavascript("window.latticeBack?.()", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }
    @Override public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_UI_HIDDEN && generating == null) worker.execute(Engine::release);
    }
    @Override protected void onDestroy() {
        new Bridge().stop();
        worker.execute(Engine::release);
        page.removeJavascriptInterface("LatticeAndroid");
        page.destroy();
        super.onDestroy();
    }
}
