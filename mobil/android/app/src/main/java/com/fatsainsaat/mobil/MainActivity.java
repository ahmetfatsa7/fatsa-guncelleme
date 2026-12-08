package com.fatsainsaat.mobil;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import org.json.JSONObject;

/**
 * Claude'daki Fatsa İnşaat uygulamasını açan ana ekran.
 * Her sayfa açılışında public/fatsa-kabuk.js (gezinme kilidi, Claude çerçevesini
 * gizleme, indirmeleri paylaş penceresine yönlendirme) claude.ai üst çerçevesine eklenir.
 */
public class MainActivity extends BridgeActivity {

    private static final String CLAUDE = "https://claude.ai";
    private String kabuk = "";
    private boolean basBetikVar = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        kabuk = varlikOku("public/fatsa-kabuk.js");
        WebView wv = getBridge().getWebView();

        // Fatsa uygulaması claudeusercontent.com çerçevesinde çalışır; oturum için üçüncü taraf çerezleri gerekli.
        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(wv, true);

        if (!kabuk.isEmpty() && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            try {
                WebViewCompat.addDocumentStartJavaScript(wv, kabuk, Collections.singleton(CLAUDE));
                basBetikVar = true;
            } catch (Exception ignored) {}
        }

        // Yedek yol: sayfa yüklenince de ekle (betik iki kez çalışmaz, kendi bayrağı var).
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                if (kabuk.isEmpty()) return;
                String url = webView.getUrl();
                if (url != null && url.startsWith(CLAUDE + "/")) {
                    webView.evaluateJavascript(kabuk, null);
                }
            }
        });

        // blob: indirmeleri sayfadaki paylaş işlevine, diğerlerini tarayıcıya yönlendir.
        wv.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
            if (url == null) return;
            if (url.startsWith("blob:") || url.startsWith("data:")) {
                String ad = android.webkit.URLUtil.guessFileName(url, contentDisposition, mimetype);
                String js = "window.__fatsaPaylas && window.__fatsaPaylas(" + JSONObject.quote(url) + "," + JSONObject.quote(ad) + ")";
                wv.evaluateJavascript(js, null);
            } else if (url.startsWith("https://") || url.startsWith("http://")) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception ignored) {}
            }
        });
    }

    private String varlikOku(String yol) {
        try (InputStream in = getAssets().open(yol)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] tampon = new byte[8192];
            int n;
            while ((n = in.read(tampon)) > 0) out.write(tampon, 0, n);
            return out.toString(StandardCharsets.UTF_8.name());
        } catch (Exception e) {
            return "";
        }
    }
}
