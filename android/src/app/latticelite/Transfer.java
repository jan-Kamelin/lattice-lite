package app.latticelite;

import android.app.*;
import android.content.Intent;
import android.os.IBinder;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;

public final class Transfer extends Service {
    static volatile Variant running;
    static volatile String error = "";
    static volatile boolean verifying, paused;

    private static final String CHANNEL = "local-model";
    private NotificationManager notifications;
    private Store store;
    private volatile HttpURLConnection connection;

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public void onCreate() {
        store = new Store(this);
        notifications = getSystemService(NotificationManager.class);
        notifications.createNotificationChannel(new NotificationChannel(CHANNEL, "Gemma downloads",
                NotificationManager.IMPORTANCE_LOW));
    }

    private Notification notification(Variant v, int percent) {
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class),
            PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, CHANNEL).setContentTitle("Lattice Lite · Gemma 3 " + v.label)
            .setContentText(verifying ? "Verifying model" : "Downloading · " + percent + "%")
            .setProgress(100, percent, verifying).setOngoing(true).setOnlyAlertOnce(true)
            .setSmallIcon(android.R.drawable.stat_sys_download).setContentIntent(open).build();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (running != null) return START_NOT_STICKY;
        Variant v = Variant.valueOf(intent.getStringExtra("variant"));
        error = "";
        paused = false;
        running = v;
        startForeground(3, notification(v, 0));
        new Thread(() -> {
            try {
                for (int attempt = 0; !paused; attempt++) {
                    try {
                        download(v);
                        break;
                    } catch (IOException e) {
                        if (paused) break;
                        if (attempt >= 2) throw e;
                        Thread.sleep(1500L << attempt);
                    }
                }
            } catch (Exception e) {
                if (!paused) error = "Download interrupted. Check your connection and storage, then resume.";
            } finally {
                verifying = false;
                stopForeground(STOP_FOREGROUND_REMOVE);
                running = null;
                stopSelf();
            }
        }, "gemma-download").start();
        return START_NOT_STICKY;
    }

    private void download(Variant v) throws Exception {
        File part = store.part(v);
        long offset = part.length();
        if (offset > v.size) { part.delete(); offset = 0; }
        if (offset < v.size) {
            HttpURLConnection c = (HttpURLConnection) new URL(v.url).openConnection();
            connection = c;
            try {
                c.setConnectTimeout(20000);
                c.setReadTimeout(25000);
                c.setRequestProperty("Accept-Encoding", "identity");
                if (offset > 0) c.setRequestProperty("Range", "bytes=" + offset + "-");
                int status = c.getResponseCode();
                if (status == 200) offset = 0;
                else if (status != 206 || !String.valueOf(c.getHeaderField("Content-Range")).startsWith("bytes " + offset + "-"))
                    throw new IOException("Range unavailable");
                int previous = -1;
                try (InputStream in = c.getInputStream();
                     FileOutputStream out = new FileOutputStream(part, offset > 0)) {
                    byte[] buffer = new byte[128 * 1024];
                    int n;
                    while (!paused && (n = in.read(buffer)) >= 0) {
                        if (offset + n > v.size) throw new IOException("Unexpected size");
                        out.write(buffer, 0, n);
                        offset += n;
                        int percent = (int)(offset * 100 / v.size);
                        if (percent > previous) {
                            notifications.notify(3, notification(v, percent));
                            previous = percent;
                        }
                    }
                    out.getFD().sync();
                }
            } finally {
                c.disconnect();
                connection = null;
            }
        }
        if (paused) return;
        if (part.length() != v.size) throw new IOException("Incomplete file");
        verifying = true;
        notifications.notify(3, notification(v, 100));
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(part)) {
            byte[] buffer = new byte[256 * 1024];
            int n;
            while (!paused && (n = in.read(buffer)) >= 0) sha.update(buffer, 0, n);
        }
        if (paused) return;
        StringBuilder hash = new StringBuilder();
        for (byte b : sha.digest()) hash.append(String.format(java.util.Locale.ROOT, "%02x", b & 255));
        if (!hash.toString().equals(v.sha)) {
            part.delete();
            error = "The download failed verification. Download a fresh copy.";
            return;
        }
        if (!part.renameTo(store.file(v))) throw new IOException("Unable to save the model");
        store.select(v);
    }

    @Override public void onTimeout(int startId, int type) {
        paused = true;
        stopSelf();
    }
    @Override public void onDestroy() {
        paused = true;
        HttpURLConnection c = connection;
        if (c != null) new Thread(c::disconnect).start();
        super.onDestroy();
    }
}
