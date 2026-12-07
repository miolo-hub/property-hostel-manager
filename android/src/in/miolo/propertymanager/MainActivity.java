package in.miolo.propertymanager;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.HttpAuthHandler;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;

public final class MainActivity extends Activity {
    private static final int SAVE_REPORT = 1;
    private static final int MAX_EXPORT_BYTES = 2 * 1024 * 1024;
    private final ExecutorService exports = Executors.newSingleThreadExecutor();
    private WebView browser;
    private LinearLayout content;
    private String authorization;
    private byte[] pendingReport;
    private boolean busy;
    private boolean prompting;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setBackgroundColor(Color.rgb(245, 248, 243));
        content.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets border = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(border.left, border.top, border.right, border.bottom);
            }
            return insets;
        });
        setContentView(content);
        content.requestApplyInsets();
        browser = new WebView(this);
        WebSettings settings = browser.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(browser, false);
        browser.setWebViewClient(new OwnerClient());
        browser.setDownloadListener((url, userAgent, disposition, mime, size) -> offerExport(url));
        showBrowser();
        browser.loadUrl(HostedOrigin.URL);
    }

    private final class OwnerClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !HostedOrigin.allows(request.getUrl().toString());
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            if (HostedOrigin.allows(request.getUrl().toString())) return null;
            return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public void onReceivedHttpAuthRequest(WebView view, HttpAuthHandler handler, String host, String realm) {
            if (!HostedOrigin.HOST.equalsIgnoreCase(host) || prompting || isFinishing()) {
                handler.cancel();
                return;
            }
            promptOwner(handler);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame() && !prompting) showRetry("Could not reach Property & Hostel Manager.");
        }
    }

    private void showBrowser() {
        content.removeAllViews();
        content.addView(browser, new LinearLayout.LayoutParams(-1, -1));
    }

    private void showRetry(String explanation) {
        content.removeAllViews();
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        int spacing = Math.round(20 * getResources().getDisplayMetrics().density);
        panel.setPadding(spacing, spacing, spacing, spacing);
        TextView message = new TextView(this);
        message.setText(explanation);
        panel.addView(message);
        Button retry = new Button(this);
        retry.setText("Try again");
        retry.setOnClickListener(view -> {
            showBrowser();
            browser.loadUrl(HostedOrigin.URL);
        });
        panel.addView(retry);
        content.addView(panel);
    }

    private void promptOwner(HttpAuthHandler handler) {
        prompting = true;
        boolean retrying = authorization != null;
        authorization = null;
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        int spacing = Math.round(24 * getResources().getDisplayMetrics().density);
        form.setPadding(spacing, 0, spacing, 0);
        EditText username = new EditText(this);
        username.setSingleLine(true);
        username.setHint("Username");
        username.setText("owner");
        EditText password = new EditText(this);
        password.setSingleLine(true);
        password.setHint("Password");
        password.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        form.addView(username);
        form.addView(password);
        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle("Owner sign-in")
            .setMessage(retrying ? "Sign-in failed. Check your credentials and try again." :
                "Use your Property & Hostel Manager credentials.")
            .setView(form).setNegativeButton("Cancel", (current, which) -> cancelSignIn(handler))
            .setPositiveButton("Sign in", null).create();
        dialog.setOnCancelListener(current -> cancelSignIn(handler));
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String name = username.getText().toString().trim();
            String secret = password.getText().toString();
            if (name.isEmpty() || name.contains(":") || secret.isEmpty()) {
                password.setError("Enter your username and password");
                return;
            }
            authorization = "Basic " + Base64.encodeToString(
                (name + ":" + secret).getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP);
            prompting = false;
            dialog.dismiss();
            handler.proceed(name, secret);
        });
    }

    private void cancelSignIn(HttpAuthHandler handler) {
        handler.cancel();
        prompting = false;
        showRetry("Sign in to open your property records.");
    }

    private void offerExport(String address) {
        String name = HostedOrigin.reportName(address);
        if (name == null || busy || pendingReport != null) return;
        String credentials = authorization;
        String sessionCookies = CookieManager.getInstance().getCookie(address);
        if (credentials == null && (sessionCookies == null || sessionCookies.isEmpty())) {
            Toast.makeText(this, "Sign in before exporting a report.", Toast.LENGTH_LONG).show();
            return;
        }
        busy = true;
        exports.execute(() -> {
            try {
                byte[] report = downloadReport(address, credentials, sessionCookies);
                runOnUiThread(() -> {
                    busy = false;
                    if (isFinishing() || isDestroyed()) return;
                    pendingReport = report;
                    Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    save.addCategory(Intent.CATEGORY_OPENABLE);
                    save.setType("text/csv");
                    save.putExtra(Intent.EXTRA_TITLE, name);
                    startActivityForResult(save, SAVE_REPORT);
                });
            } catch (IOException error) {
                runOnUiThread(() -> {
                    busy = false;
                    if (!isFinishing()) Toast.makeText(this, "Could not download the report.", Toast.LENGTH_LONG).show();
                });
            }
        });
    }

    private byte[] downloadReport(String address, String credentials, String sessionCookies) throws IOException {
        HttpsURLConnection connection = (HttpsURLConnection) new URL(address).openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(15000);
        connection.setInstanceFollowRedirects(false);
        if (credentials != null) connection.setRequestProperty("Authorization", credentials);
        if (sessionCookies != null && !sessionCookies.isEmpty()) connection.setRequestProperty("Cookie", sessionCookies);
        try {
            String mime = connection.getContentType();
            if (connection.getResponseCode() != 200 || mime == null || !mime.startsWith("text/csv")) {
                throw new IOException("A CSV report was not returned");
            }
            try (InputStream input = connection.getInputStream();
                 ByteArrayOutputStream result = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (result.size() + count > MAX_EXPORT_BYTES) throw new IOException("Report exceeded the export limit");
                    result.write(buffer, 0, count);
                }
                return result.toByteArray();
            }
        } finally {
            connection.disconnect();
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != SAVE_REPORT) return;
        byte[] report = pendingReport;
        pendingReport = null;
        Uri destination = data == null ? null : data.getData();
        if (result != RESULT_OK || destination == null || report == null) return;
        exports.execute(() -> {
            try (OutputStream output = getContentResolver().openOutputStream(destination)) {
                if (output == null) throw new IOException("Could not open a save destination");
                output.write(report);
                runOnUiThread(() -> Toast.makeText(this, "Report saved.", Toast.LENGTH_SHORT).show());
            } catch (IOException error) {
                runOnUiThread(() -> Toast.makeText(this, "Could not save the report.", Toast.LENGTH_LONG).show());
            }
        });
    }

    @Override
    public void onBackPressed() {
        if (browser.getParent() != null && browser.canGoBack()) browser.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        authorization = null;
        pendingReport = null;
        content.removeAllViews();
        browser.destroy();
        exports.shutdownNow();
        super.onDestroy();
    }
}
