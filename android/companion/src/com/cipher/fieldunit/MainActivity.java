package com.cipher.fieldunit;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebSettings;

/**
 * Cipher Field Unit - companion v0.
 *
 * Offline-first shell: loads the bundled Field Unit page (assets/index.html).
 * The page itself attempts the paired PC daemon and shows an honest
 * UNREACHABLE state until tunnel pairing is configured (brief: COMPANION_APP_BRIEF).
 * No cloud, no telemetry; loopback/loopback-tunnel only.
 */
public class MainActivity extends Activity {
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
        web.loadUrl("file:///android_asset/index.html");
    }
}
