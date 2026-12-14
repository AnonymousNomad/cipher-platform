package com.cipher.fieldunit;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.WebSettings;
import android.webkit.WebView;

/**
 * Cipher Field Unit - companion v0.
 *
 * Offline-first shell: loads the bundled Field Unit page (assets/index.html).
 * The page itself attempts the paired PC daemon and shows an honest
 * UNREACHABLE state until pairing is configured (brief: COMPANION_APP_BRIEF).
 * No cloud, no telemetry; loopback/loopback-tunnel only.
 *
 * PAIRING: the PC renders a QR (cipher-pair://v1?a=<addr b64url>&t=<token>);
 * the tablet's camera scans it and the system delivers a VIEW intent here.
 * MainActivity decodes it and hands it to the page as a URL fragment - the
 * credential never transits a network surface, only the app's own load URL.
 */
public class MainActivity extends Activity {
    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        // The pairing flow and on-device notes use localStorage. Without the
        // DOM storage flag every localStorage access THROWS on file:// - the
        // v0.2.0 build shipped without it and the honest states never rendered.
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        setContentView(web);
        this.web = web;
        web.loadUrl(startUrl());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String url = withPairFragment(intent);
        if (url != null && web != null) web.loadUrl(url);
    }

    private String startUrl() {
        String url = "file:///android_asset/index.html";
        String pair = pairData(getIntent());
        return pair != null ? url + "#pair=" + Uri.encode(pair) : url;
    }

    private String withPairFragment(Intent intent) {
        String pair = pairData(intent);
        return pair != null ? "file:///android_asset/index.html#pair=" + Uri.encode(pair) : null;
    }

    /** Decode a cipher-pair://v1?a=<addr b64url>&t=<token> intent into addr|token, or null. */
    private static String pairData(Intent intent) {
        Uri d = intent == null ? null : intent.getData();
        if (d == null || !"cipher-pair".equals(d.getScheme())) return null;
        String a = d.getQueryParameter("a");
        String t = d.getQueryParameter("t");
        if (a == null || t == null || !t.matches("[A-Za-z0-9]{40,}")) return null;
        try {
            a = new String(Base64.decode(a, Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP), "UTF-8");
        } catch (Exception e) {
            return null;
        }
        if (!a.startsWith("http")) return null;
        return a + "|" + t;
    }
}
