package com.lin2951.whateverphone;

import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WhateverMediaPlugin.class);
        super.onCreate(savedInstanceState);
        WebView wv = getBridge().getWebView();
        WebSettings s = wv.getSettings();
        // 切歌、自动播放下一首不需要再点一下
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        // 关闭滚动到边缘的拉伸光效，滑动更跟手
        wv.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
    }

    @Override
    public void onPause() {
        super.onPause();
        keepWebViewAlive();
    }

    @Override
    public void onStop() {
        super.onStop();
        keepWebViewAlive();
    }

    /** 切到后台 / 锁屏时保持网页继续运行，音乐不中断、下一首能自动播放 */
    private void keepWebViewAlive() {
        try {
            WebView wv = getBridge().getWebView();
            wv.onResume();
            wv.resumeTimers();
        } catch (Exception ignored) {
        }
    }
}
