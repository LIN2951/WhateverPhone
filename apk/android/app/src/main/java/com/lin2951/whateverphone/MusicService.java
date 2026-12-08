package com.lin2951.whateverphone;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.widget.RemoteViews;

import androidx.core.app.NotificationCompat;

/**
 * 音乐前台服务：让应用在后台/锁屏时继续播放。
 * 通知用自定义的单行小布局（RemoteViews），不用系统的大号媒体卡片。
 */
public class MusicService extends Service {
    static final String CHANNEL = "whatever_music_mini";
    static final String ACTION_UPDATE = "whatever.music.UPDATE";
    static final String ACTION_BTN = "whatever.music.BUTTON";
    static final int NOTIF_ID = 7300;
    static volatile boolean running = false;

    private String title = "正在播放";
    private String artist = "";
    private boolean playing = false;
    private PowerManager.WakeLock wakeLock;

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        createChannel();
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Whatever:music");
            wakeLock.setReferenceCounted(false);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_BTN.equals(action)) {
            String btn = intent.getStringExtra("btn");
            if ("close".equals(btn)) {
                WhateverMediaPlugin.emit("close");
                stopSelf();
                return START_NOT_STICKY;
            }
            if ("toggle".equals(btn)) playing = !playing; // 先切换图标，网页随后会回传真实状态
            WhateverMediaPlugin.emit(btn);
        } else if (intent != null) {
            title = intent.getStringExtra("title");
            artist = intent.getStringExtra("artist");
            playing = intent.getBooleanExtra("playing", false);
            if (title == null || title.isEmpty()) title = "正在播放";
            if (artist == null) artist = "";
        }
        Notification n = build();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIF_ID, n);
        }
        // 播放时保持 CPU 唤醒（锁屏不断歌），暂停时释放省电
        if (wakeLock != null) {
            if (playing && !wakeLock.isHeld()) wakeLock.acquire(6 * 60 * 60 * 1000L);
            else if (!playing && wakeLock.isHeld()) wakeLock.release();
        }
        return START_NOT_STICKY;
    }

    private PendingIntent btn(String name, int req) {
        Intent i = new Intent(this, MusicService.class);
        i.setAction(ACTION_BTN);
        i.putExtra("btn", name);
        return PendingIntent.getService(this, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification build() {
        RemoteViews mini = new RemoteViews(getPackageName(), R.layout.notif_music_mini);
        String line = artist.isEmpty() ? title : title + " · " + artist;
        mini.setTextViewText(R.id.mini_title, line);
        mini.setImageViewResource(R.id.mini_toggle, playing ? R.drawable.ic_mini_pause : R.drawable.ic_mini_play);
        mini.setOnClickPendingIntent(R.id.mini_prev, btn("prev", 1));
        mini.setOnClickPendingIntent(R.id.mini_toggle, btn("toggle", 2));
        mini.setOnClickPendingIntent(R.id.mini_next, btn("next", 3));
        mini.setOnClickPendingIntent(R.id.mini_close, btn("close", 4));

        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent openPi = PendingIntent.getActivity(this, 9, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        return new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_music)
                .setContentTitle(title)
                .setContentText(artist)
                .setCustomContentView(mini)
                .setCustomBigContentView(mini)       // 展开也保持同样小巧
                .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
                .setContentIntent(openPi)
                .setOngoing(playing)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setSilent(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .build();
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "音乐播放", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("后台播放时的小号音乐控制条");
        ch.setShowBadge(false);
        ch.setSound(null, null);
        nm.createNotificationChannel(ch);
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // 从最近任务划掉应用 → 停止播放并移除通知
        stopSelf();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        running = false;
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        stopForeground(true);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
