package app.latticelite;

import android.app.ActivityManager;
import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.File;

final class Store {
    final File folder;
    final SharedPreferences prefs;
    final ActivityManager manager;
    final int cores = Runtime.getRuntime().availableProcessors();

    Store(Context context) {
        folder = context.getNoBackupFilesDir();
        prefs = context.getSharedPreferences("models", Context.MODE_PRIVATE);
        manager = context.getSystemService(ActivityManager.class);
    }
    File file(Variant v) { return new File(folder, v.sha + ".gguf"); }
    File part(Variant v) { return new File(folder, v.sha + ".part"); }
    boolean ready(Variant v) { return file(v).length() == v.size; }
    long saved(Variant v) { return ready(v) ? v.size : Math.min(part(v).length(), v.size); }
    void select(Variant v) { prefs.edit().putString("active", v.name()).apply(); }
    Variant current() {
        String choice = prefs.getString("active", "");
        for (Variant v : Variant.values()) if (v.name().equals(choice) && ready(v)) return v;
        return null;
    }
    ActivityManager.MemoryInfo memory() {
        ActivityManager.MemoryInfo info = new ActivityManager.MemoryInfo();
        manager.getMemoryInfo(info);
        return info;
    }
    String check(Variant v, ActivityManager.MemoryInfo info, long disk) {
        if (info.lowMemory) return "Close other apps to free up RAM";
        if (manager.isLowRamDevice() && v != Variant.SMALL) return "Use the compact model on this device";
        return v.check(info.totalMem, info.availMem, disk, cores, saved(v));
    }
    String state() throws JSONException {
        ActivityManager.MemoryInfo info = memory();
        long disk = folder.getUsableSpace();
        JSONArray models = new JSONArray();
        Variant best = null;
        for (Variant v : Variant.values()) {
            String reason = check(v, info, disk);
            if (reason.isEmpty()) best = v;
            models.put(new JSONObject().put("id", v.name()).put("label", v.label)
                .put("size", v.size).put("saved", saved(v)).put("installed", ready(v)).put("reason", reason));
        }
        Variant active = current(), busy = Transfer.running;
        return new JSONObject().put("total", info.totalMem).put("free", info.availMem)
            .put("disk", disk).put("cores", cores).put("models", models)
            .put("active", active == null ? "" : active.name())
            .put("best", best == null ? "" : best.name())
            .put("busy", busy == null ? "" : busy.name())
            .put("verifying", Transfer.verifying).put("error", Transfer.error).toString();
    }
}
