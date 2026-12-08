package com.lin2951.whateverphone;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** 网页 ↔ 安卓：音乐后台服务 + 小巧通知 + 聊天消息通知 */
@CapacitorPlugin(name = "WhateverMedia")
public class WhateverMediaPlugin extends Plugin {
    static final String CHAT_CHANNEL = "whatever_chat";
    private static WhateverMediaPlugin instance;

    @Override
    public void load() {
        instance = this;
        createChatChannel(getContext());
    }

    /** 通知栏按钮 → 网页 */
    static void emit(String action) {
        WhateverMediaPlugin p = instance;
        if (p == null) return;
        JSObject data = new JSObject();
        data.put("action", action);
        p.notifyListeners("action", data, true);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getActivity() != null &&
                ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(getActivity(), new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7301);
        }
        call.resolve();
    }

    @PluginMethod
    public void update(PluginCall call) {
        Context ctx = getContext();
        Intent i = new Intent(ctx, MusicService.class);
        i.setAction(MusicService.ACTION_UPDATE);
        i.putExtra("title", call.getString("title", "正在播放"));
        i.putExtra("artist", call.getString("artist", ""));
        i.putExtra("playing", Boolean.TRUE.equals(call.getBoolean("playing", false)));
        try {
            if (MusicService.running) ctx.startService(i);
            else ContextCompat.startForegroundService(ctx, i);
            call.resolve();
        } catch (Exception e) {
            call.reject("无法启动后台播放：" + e.getMessage());
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context ctx = getContext();
        if (MusicService.running) ctx.stopService(new Intent(ctx, MusicService.class));
        call.resolve();
    }

    @PluginMethod
    public void notify(PluginCall call) {
        Context ctx = getContext();
        int id = call.getInt("id", 1000);
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        PendingIntent pi = PendingIntent.getActivity(ctx, id, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        // 普通单行通知：只有名字和一句话，不展开大卡片
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHAT_CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_chat)
                .setContentTitle(call.getString("title", "新消息"))
                .setContentText(call.getString("body", ""))
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setAutoCancel(true)
                .setContentIntent(pi);
        try {
            NotificationManagerCompat.from(ctx).notify(id, b.build());
        } catch (SecurityException ignored) {
            // 用户没开通知权限
        }
        call.resolve();
    }

    static void createChatChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CHAT_CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHAT_CHANNEL, "聊天消息", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("应用在后台时收到的新回复");
        nm.createNotificationChannel(ch);
    }
}
