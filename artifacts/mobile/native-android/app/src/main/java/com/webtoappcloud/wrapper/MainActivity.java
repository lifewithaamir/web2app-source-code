package com.webtoappcloud.wrapper;

import android.app.Activity;
import android.app.DownloadManager;
import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.content.pm.ActivityInfo;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.webkit.WebViewCompat;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final int FILE_CHOOSER_REQUEST = 4107;
    private static final int DOWNLOAD_PERMISSION_REQUEST = 4108;
    private static final int PULL_REFRESH_DISTANCE_DP = 96;
    private static final int MAX_BRIDGE_MESSAGE_LENGTH = 16_384;
    private static final ValueCallback<String> NO_OP_JAVASCRIPT_RESULT = value -> { };
    private static final String PWA_AND_PAGE_BRIDGE = ""
        + "(function(){"
        + "if(window.__webToAppCloudNativeBridgeInstalled)return;"
        + "window.__webToAppCloudNativeBridgeInstalled=true;"
        + "window.__WEBTOAPPCLOUD_NATIVE_APP__=true;"
        + "window.__WEBTOAPPCLOUD_DISABLE_PWA_INSTALL_PROMPT__=true;"
        + "var active=true,observer=null,timers=[],lastTop=null,lastPull=null,lastScroll=null;"
        + "function blockInstall(e){if(!e)return;try{e.preventDefault();}catch(_){}"
        + "try{e.stopImmediatePropagation();}catch(_){}}"
        + "function post(payload){if(!active)return false;try{var b=window.WebToApp;"
        + "if(!b||typeof b.postMessage!=='function')return false;b.postMessage(JSON.stringify(payload));return true;"
        + "}catch(_){return false;}}"
        + "function visible(el){if(!el||!el.isConnected)return false;try{var s=window.getComputedStyle(el),r=el.getBoundingClientRect();"
        + "return s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity||1)>.01&&r.width>0&&r.height>0;"
        + "}catch(_){return false;}}"
        + "function hasTop(){var es=document.querySelectorAll('a,button,[role=button],input[type=button],input[type=submit]');"
        + "var p=/(back[\\s_-]*to[\\s_-]*top|scroll[\\s_-]*to[\\s_-]*top|go[\\s_-]*to[\\s_-]*top|page[\\s_-]*top|to[\\s_-]*top)/i;"
        + "for(var i=0;i<es.length;i++){var e=es[i];if(!visible(e))continue;"
        + "var label=[e.id,e.className,e.getAttribute('aria-label'),e.getAttribute('title'),e.getAttribute('data-testid'),e.getAttribute('href'),e.textContent].join(' ');"
        + "if(p.test(label)||/(^|[#/])top([/?#]|$)/i.test(e.getAttribute('href')||''))return true;"
        + "var h=e.getAttribute('onclick')||'';if(/scroll(To|By)|scrollTop/i.test(h)&&/top|0/i.test(h))return true;}return false;}"
        + "function hasPull(){"
        + "if(window.__WEBTOAPPCLOUD_WEBSITE_PULL_TO_REFRESH__===true)return true;"
        + "if(document.querySelector('[data-webtoapp-pull-to-refresh],[data-pull-to-refresh],.pull-to-refresh,.pulltorefresh,.swipe-refresh,.ptr'))return true;"
        + "var es=document.querySelectorAll('a,button,[role=button],[aria-label],[title]');"
        + "var p=/(pull[\\s_-]*to[\\s_-]*refresh|pull[\\s_-]*down[\\s_-]*(to[\\s_-]*)?refresh|swipe[\\s_-]*down[\\s_-]*(to[\\s_-]*)?(refresh|reload)|refresh[\\s_-]*on[\\s_-]*pull)/i;"
        + "for(var i=0;i<es.length;i++){var e=es[i];if(!visible(e))continue;"
        + "var label=[e.id,e.className,e.getAttribute('aria-label'),e.getAttribute('title'),e.getAttribute('data-testid'),e.textContent].join(' ');"
        + "if(p.test(label))return true;}return false;}"
        + "function report(){if(!active)return;var root=document.documentElement;if(!root)return;try{"
        + "var top=hasTop(),pull=hasPull(),y=window.pageYOffset||root.scrollTop||(document.body&&document.body.scrollTop)||0;"
        + "var can=root.scrollHeight>window.innerHeight+24;"
        + "if(top!==lastTop&&post({type:'top',available:top}))lastTop=top;"
        + "if(pull!==lastPull&&post({type:'pull',available:pull}))lastPull=pull;"
        + "var s=Math.round(y)+':'+can;if(s!==lastScroll&&post({type:'scroll',y:y,canScroll:can}))lastScroll=s;"
        + "}catch(_){}}"
        + "function cleanup(){if(!active)return;active=false;"
        + "window.removeEventListener('beforeinstallprompt',blockInstall,true);"
        + "window.removeEventListener('scroll',report);window.removeEventListener('resize',report);"
        + "window.removeEventListener('pagehide',cleanup);document.removeEventListener('DOMContentLoaded',attach);"
        + "if(observer){try{observer.disconnect();}catch(_){}observer=null;}"
        + "for(var i=0;i<timers.length;i++)window.clearTimeout(timers[i]);timers=[];}"
        + "function attach(){if(!active||observer)return;var root=document.documentElement;"
        + "if(!root){document.addEventListener('DOMContentLoaded',attach,{once:true});return;}"
        + "window.addEventListener('scroll',report,{passive:true});window.addEventListener('resize',report);"
        + "if(typeof MutationObserver==='function'){observer=new MutationObserver(function(){if(active)report();});"
        + "observer.observe(root,{childList:true,subtree:true,attributes:true,"
        + "attributeFilter:['id','class','style','aria-label','title','href','data-testid','data-pull-to-refresh','data-webtoapp-pull-to-refresh']});}"
        + "timers=[0,600,1500].map(function(ms){return window.setTimeout(report,ms);});}"
        + "window.addEventListener('beforeinstallprompt',blockInstall,true);"
        + "window.addEventListener('pagehide',cleanup,{once:true});attach();"
        + "})();";

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private JSONObject config;
    private FrameLayout root;
    private WebView webView;
    private View startupOverlay;
    private TextView startupMessage;
    private ProgressBar pageProgress;
    private ProgressBar pullProgress;
    private TextView backToTop;
    private ValueCallback<Uri[]> fileChooserCallback;
    private PendingDownload pendingDownload;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private int previousOrientation;
    private Runnable hideSplashTask;
    private Runnable hidePullRefreshTask;
    private boolean splashHidePending;
    private boolean documentStartScriptInstalled;
    private volatile boolean destroyed;
    private boolean activityResumed;
    private boolean startupRetryable = true;
    private boolean hasShownWebsite;
    private boolean websiteHasPullToRefresh;
    private boolean initialLoadFailed;
    private boolean websiteHasBackToTop;
    private boolean pageCanScroll;
    private int pageScrollY;
    private float touchStartX;
    private float touchStartY;
    private boolean pullRefreshArmed;
    private long lastRefreshAt;
    private int backgroundColor = Color.rgb(30, 41, 59);
    private int accentColor = Color.rgb(212, 175, 55);

    private static final class PendingDownload {
        final String url;
        final String userAgent;
        final String contentDisposition;
        final String mimeType;
        final String fileName;

        PendingDownload(String url, String userAgent, String contentDisposition, String mimeType, String fileName) {
            this.url = url;
            this.userAgent = userAgent;
            this.contentDisposition = contentDisposition;
            this.mimeType = mimeType;
            this.fileName = fileName;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        boolean configLoaded;
        try {
            config = loadConfig();
            configLoaded = true;
        } catch (IOException | JSONException | RuntimeException error) {
            config = new JSONObject();
            configLoaded = false;
        }
        backgroundColor = colorFromConfig("backgroundColor", backgroundColor);
        accentColor = colorFromConfig("accentColor", accentColor);
        configureSystemBars();

        root = new FrameLayout(this);
        root.setBackgroundColor(backgroundColor);
        applySystemInsets();
        setContentView(root);

        createWebView();
        createProgressIndicators();
        createBackToTopButton();
        createStartupOverlay();

        if (!configLoaded) {
            showStartupError(
                "This app could not read its setup. Reinstall it or contact the app provider.",
                false
            );
            return;
        }
        String websiteUrl = config.optString("websiteUrl", "");
        if (!isValidWebsiteUrl(websiteUrl)) {
            showStartupError("This app has an invalid website address.", false);
            return;
        }
        try {
            webView.loadUrl(websiteUrl);
        } catch (RuntimeException error) {
            showStartupError("This website could not be opened. Check the address and try again.");
        }
    }

    private JSONObject loadConfig() throws IOException, JSONException {
        try (InputStream input = getAssets().open("web2app-config.json")) {
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            int read;
            while ((read = input.read(buffer)) != -1) {
                output.write(buffer, 0, read);
            }
            return new JSONObject(new String(output.toByteArray(), StandardCharsets.UTF_8));
        }
    }

    private boolean isValidWebsiteUrl(String websiteUrl) {
        if (websiteUrl == null || websiteUrl.trim().isEmpty()) return false;
        try {
            Uri uri = Uri.parse(websiteUrl);
            String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
            return ("https".equals(scheme) || "http".equals(scheme))
                && uri.getHost() != null && !uri.getHost().trim().isEmpty();
        } catch (RuntimeException error) {
            return false;
        }
    }

    private int colorFromConfig(String key, int fallback) {
        try {
            return Color.parseColor(config.optString(key));
        } catch (IllegalArgumentException error) {
            return fallback;
        }
    }

    private void configureSystemBars() {
        Window window = getWindow();
        window.setStatusBarColor(backgroundColor);
        window.setNavigationBarColor(backgroundColor);
        window.getDecorView().setSystemUiVisibility(
            isLightColor(backgroundColor) ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0
        );
    }

    private void applySystemInsets() {
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            int left;
            int top;
            int right;
            int bottom;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                android.graphics.Insets systemBars = insets.getInsets(WindowInsets.Type.systemBars());
                left = systemBars.left;
                top = systemBars.top;
                right = systemBars.right;
                bottom = systemBars.bottom;
            } else {
                left = insets.getSystemWindowInsetLeft();
                top = insets.getSystemWindowInsetTop();
                right = insets.getSystemWindowInsetRight();
                bottom = insets.getSystemWindowInsetBottom();
            }
            view.setPadding(left, top, right, bottom);
            return insets;
        });
        root.requestApplyInsets();
    }

    private boolean isLightColor(int color) {
        double luminance = (0.299 * Color.red(color) + 0.587 * Color.green(color)
            + 0.114 * Color.blue(color)) / 255.0;
        return luminance > 0.68;
    }

    private void createWebView() {
        webView = new WebView(this) {
            @Override
            public boolean onTouchEvent(MotionEvent event) {
                switch (event.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        touchStartX = event.getX();
                        touchStartY = event.getY();
                        pullRefreshArmed = false;
                        break;
                    case MotionEvent.ACTION_MOVE:
                        float dy = event.getY() - touchStartY;
                        float dx = Math.abs(event.getX() - touchStartX);
                        pullRefreshArmed = config.optBoolean("enablePullToRefresh", false)
                            && !websiteHasPullToRefresh
                            && getScrollY() <= 0
                            && dy > dp(PULL_REFRESH_DISTANCE_DP)
                            && dy > dx * 1.25f;
                        break;
                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:
                        if (event.getActionMasked() == MotionEvent.ACTION_UP
                            && pullRefreshArmed && !websiteHasPullToRefresh
                            && System.currentTimeMillis() - lastRefreshAt > 1200) {
                            lastRefreshAt = System.currentTimeMillis();
                            pullRefreshArmed = false;
                            reloadWebsite();
                            return true;
                        }
                        pullRefreshArmed = false;
                        break;
                    default:
                        break;
                }
                return super.onTouchEvent(event);
            }
        };
        webView.setBackgroundColor(backgroundColor);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);
        webView.addJavascriptInterface(new NativeBridge(), "WebToApp");
        try {
            WebViewCompat.addDocumentStartJavaScript(
                webView, PWA_AND_PAGE_BRIDGE, Collections.singleton("*")
            );
            documentStartScriptInstalled = true;
        } catch (RuntimeException ignored) {
            documentStartScriptInstalled = false;
        }

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                if (!isCurrentWebView(view)) return;
                removePendingTask(hideSplashTask);
                hideSplashTask = null;
                splashHidePending = false;
                initialLoadFailed = false;
                websiteHasBackToTop = false;
                websiteHasPullToRefresh = false;
                pageCanScroll = false;
                pageScrollY = 0;
                pullRefreshArmed = false;
                updateBackToTop();
                pageProgress.setProgress(0);
                pageProgress.setVisibility(View.VISIBLE);
                if (!hasShownWebsite) startupOverlay.setVisibility(View.VISIBLE);
                if (!documentStartScriptInstalled) {
                    view.evaluateJavascript(PWA_AND_PAGE_BRIDGE, NO_OP_JAVASCRIPT_RESULT);
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (!isCurrentWebView(view)) return;
                CookieManager.getInstance().flush();
                if (!documentStartScriptInstalled) {
                    view.evaluateJavascript(PWA_AND_PAGE_BRIDGE, NO_OP_JAVASCRIPT_RESULT);
                }
                if (initialLoadFailed) return;
                scheduleHideSplash(view);
                view.evaluateJavascript(
                    "window.dispatchEvent(new Event('resize'));",
                    NO_OP_JAVASCRIPT_RESULT
                );
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!isCurrentWebView(view) || request == null || request.getUrl() == null) return true;
                return openUrl(request.getUrl().toString());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (!isCurrentWebView(view)) return true;
                return openUrl(url);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    && isCurrentWebView(view) && request != null && request.isForMainFrame()) {
                    removePendingTask(hideSplashTask);
                    hideSplashTask = null;
                    showStartupError("We could not load this website. Check your connection and try again.");
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int progress) {
                if (!isCurrentWebView(view) || pageProgress == null) return;
                pageProgress.setProgress(progress);
                pageProgress.setVisibility(progress >= 100 ? View.GONE : View.VISIBLE);
            }

            @Override
            public boolean onShowFileChooser(
                WebView view, ValueCallback<Uri[]> callback, FileChooserParams params
            ) {
                if (!isCurrentWebView(view) || callback == null || params == null) return false;
                completeFileChooser(null, true);
                fileChooserCallback = callback;
                try {
                    Intent picker = params.createIntent();
                    startActivityForResult(picker, FILE_CHOOSER_REQUEST);
                    return true;
                } catch (RuntimeException error) {
                    completeFileChooser(null, false);
                    Toast.makeText(MainActivity.this, "No file picker is available.", Toast.LENGTH_SHORT).show();
                    return false;
                }
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (!isActivityActive() || view == null || callback == null) return;
                if (fullscreenView != null) {
                    safelyHideCustomView(callback);
                    return;
                }
                fullscreenView = view;
                fullscreenCallback = callback;
                previousOrientation = getRequestedOrientation();
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR);
                webView.setVisibility(View.GONE);
                root.addView(fullscreenView, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
                ));
                getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                );
            }

            @Override
            public void onHideCustomView() {
                if (!isActivityActive()) return;
                hideFullscreenView();
            }
        });

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(
                String url, String userAgent, String contentDisposition, String mimeType, long contentLength
            ) {
                if (isActivityActive() && isCurrentWebView(webView)) {
                    enqueueDownload(url, userAgent, contentDisposition, mimeType);
                }
            }
        });
        root.addView(webView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ));
    }

    private boolean openUrl(String url) {
        if (!isActivityActive() || url == null || url.trim().isEmpty()) return true;
        Uri uri;
        try {
            uri = Uri.parse(url);
        } catch (RuntimeException error) {
            return true;
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        if ("http".equals(scheme) || "https".equals(scheme)) return false;
        if ("about".equals(scheme) || "blob".equals(scheme) || "data".equals(scheme)) return false;
        if ("file".equals(scheme) || "content".equals(scheme) || "javascript".equals(scheme)) return true;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (RuntimeException ignored) {
            if (isActivityActive()) {
                Toast.makeText(this, "No app can open this link.", Toast.LENGTH_SHORT).show();
            }
        }
        return true;
    }

    private void enqueueDownload(String url, String userAgent, String contentDisposition, String mimeType) {
        enqueueDownload(url, userAgent, contentDisposition, mimeType, null);
    }

    private void enqueueDownload(
        String url, String userAgent, String contentDisposition, String mimeType, String requestedFileName
    ) {
        if (!isActivityActive() || url == null || url.trim().isEmpty()) return;
        try {
            Uri uri = Uri.parse(url);
            String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
            if ((!scheme.equals("https") && !scheme.equals("http")) || uri.getHost() == null) {
                throw new IllegalArgumentException("Only web downloads are supported.");
            }
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
                && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                if (pendingDownload == null) {
                    pendingDownload = new PendingDownload(
                        url, userAgent, contentDisposition, mimeType, requestedFileName
                    );
                    requestPermissions(
                        new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE},
                        DOWNLOAD_PERMISSION_REQUEST
                    );
                    Toast.makeText(this, "Allow storage access to save this download.", Toast.LENGTH_LONG).show();
                } else {
                    Toast.makeText(this, "A download is already waiting for storage access.", Toast.LENGTH_SHORT).show();
                }
                return;
            }
            enqueueDownloadNow(url, userAgent, contentDisposition, mimeType, requestedFileName);
        } catch (RuntimeException error) {
            Toast.makeText(this, "This download could not be started.", Toast.LENGTH_LONG).show();
        }
    }

    private void enqueueDownloadNow(
        String url, String userAgent, String contentDisposition, String mimeType, String requestedFileName
    ) {
        try {
            Uri uri = Uri.parse(url);
            DownloadManager.Request request = new DownloadManager.Request(uri);
            String fileName = requestedFileName == null || requestedFileName.trim().isEmpty()
                ? URLUtil.guessFileName(url, contentDisposition, mimeType)
                : requestedFileName.trim();
            fileName = sanitizeDownloadFileName(fileName);
            request.setTitle(fileName);
            request.setDescription("Downloading from " + uri.getHost());
            if (mimeType != null && !mimeType.trim().isEmpty()) request.setMimeType(mimeType);
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
            if (userAgent != null && !userAgent.trim().isEmpty()) request.addRequestHeader("User-Agent", userAgent);
            String cookies = CookieManager.getInstance().getCookie(url);
            if (cookies != null) request.addRequestHeader("Cookie", cookies);
            DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            if (manager == null) throw new IllegalStateException("Download service unavailable");
            manager.enqueue(request);
            Toast.makeText(this, "Download started.", Toast.LENGTH_SHORT).show();
        } catch (RuntimeException error) {
            Toast.makeText(this, "This download could not be started.", Toast.LENGTH_LONG).show();
        }
    }

    private boolean isAllowedNativeBridgeDownload(String url) {
        if (!isActivityActive() || webView == null || url == null || url.trim().isEmpty()
            || webView.getUrl() == null) return false;
        try {
            Uri target = Uri.parse(url);
            Uri currentPage = Uri.parse(webView.getUrl());
            String targetScheme = target.getScheme() == null ? "" : target.getScheme().toLowerCase();
            String pageScheme = currentPage.getScheme() == null ? "" : currentPage.getScheme().toLowerCase();
            return targetScheme.equals(pageScheme)
                && targetScheme.equals("https")
                && target.getHost() != null
                && target.getHost().equalsIgnoreCase(currentPage.getHost())
                && target.getPort() == currentPage.getPort()
                && "/api/apps/current/download".equals(target.getPath());
        } catch (RuntimeException error) {
            return false;
        }
    }

    private String sanitizeDownloadFileName(String fileName) {
        String sanitized = fileName == null ? "" : fileName.replaceAll("[^A-Za-z0-9._ -]", "_").trim();
        if (sanitized.isEmpty() || sanitized.equals(".") || sanitized.equals("..")) return "download";
        return sanitized.length() > 120 ? sanitized.substring(0, 120) : sanitized;
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (!isActivityActive()) return;
        if (requestCode != DOWNLOAD_PERMISSION_REQUEST) return;
        PendingDownload download = pendingDownload;
        pendingDownload = null;
        if (download == null) return;
        if (grantResults != null && grantResults.length > 0
            && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            enqueueDownloadNow(
                download.url, download.userAgent, download.contentDisposition, download.mimeType, download.fileName
            );
        } else {
            Toast.makeText(this, "Storage permission was not granted, so the file was not saved.", Toast.LENGTH_LONG).show();
        }
    }

    private void createProgressIndicators() {
        pageProgress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        pageProgress.setMax(100);
        pageProgress.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
        FrameLayout.LayoutParams pageParams = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.TOP
        );
        root.addView(pageProgress, pageParams);

        pullProgress = new ProgressBar(this);
        pullProgress.setIndeterminate(true);
        pullProgress.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(accentColor));
        pullProgress.setVisibility(View.GONE);
        FrameLayout.LayoutParams pullParams = new FrameLayout.LayoutParams(dp(36), dp(36), Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        pullParams.topMargin = dp(16);
        root.addView(pullProgress, pullParams);
    }

    private void createBackToTopButton() {
        backToTop = new TextView(this);
        backToTop.setText("↑");
        backToTop.setTextColor(isLightColor(backgroundColor) ? Color.WHITE : Color.WHITE);
        backToTop.setTextSize(28);
        backToTop.setGravity(Gravity.CENTER);
        backToTop.setContentDescription("Back to top");
        backToTop.setFocusable(true);
        GradientDrawable buttonBackground = new GradientDrawable();
        buttonBackground.setColor(accentColor);
        buttonBackground.setShape(GradientDrawable.OVAL);
        backToTop.setBackground(buttonBackground);
        backToTop.setElevation(dp(6));
        backToTop.setVisibility(View.GONE);
        backToTop.setOnClickListener(view -> {
            if (isActivityActive() && webView != null) {
                webView.evaluateJavascript(
                    "window.scrollTo({top:0,behavior:'smooth'});true;",
                    NO_OP_JAVASCRIPT_RESULT
                );
            }
        });
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(dp(52), dp(52), Gravity.BOTTOM | Gravity.END);
        params.setMargins(0, 0, dp(18), dp(24));
        root.addView(backToTop, params);
    }

    private void createStartupOverlay() {
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER);
        content.setPadding(dp(28), dp(24), dp(28), dp(24));
        content.setBackgroundColor(backgroundColor);

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.app_icon);
        logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        LinearLayout.LayoutParams logoParams = new LinearLayout.LayoutParams(dp(96), dp(96));
        logoParams.bottomMargin = dp(20);
        content.addView(logo, logoParams);

        TextView appName = new TextView(this);
        appName.setText(config.optString("appName", "WebToApp Cloud"));
        appName.setTextColor(isLightColor(backgroundColor) ? Color.DKGRAY : Color.WHITE);
        appName.setTextSize(20);
        appName.setGravity(Gravity.CENTER);
        content.addView(appName);

        startupMessage = new TextView(this);
        startupMessage.setText("Loading your website…");
        startupMessage.setTextColor(isLightColor(backgroundColor) ? Color.DKGRAY : Color.LTGRAY);
        startupMessage.setTextSize(14);
        startupMessage.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams messageParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        );
        messageParams.topMargin = dp(14);
        content.addView(startupMessage, messageParams);

        ProgressBar spinner = new ProgressBar(this);
        spinner.setIndeterminate(true);
        spinner.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(accentColor));
        LinearLayout.LayoutParams spinnerParams = new LinearLayout.LayoutParams(dp(40), dp(40));
        spinnerParams.topMargin = dp(18);
        content.addView(spinner, spinnerParams);

        Button retry = new Button(this);
        retry.setText("Try again");
        retry.setVisibility(View.GONE);
        retry.setOnClickListener(view -> retryWebsite());
        LinearLayout.LayoutParams retryParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
        );
        retryParams.topMargin = dp(12);
        content.addView(retry, retryParams);

        startupOverlay = content;
        startupOverlay.setTag(retry);
        root.addView(startupOverlay, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ));
    }

    private void showStartupError(String message) {
        showStartupError(message, true);
    }

    private void showStartupError(String message, boolean retryable) {
        if (!isActivityActive() || startupMessage == null || startupOverlay == null) return;
        initialLoadFailed = true;
        splashHidePending = false;
        startupRetryable = retryable;
        startupMessage.setText(message);
        ViewGroup content = (ViewGroup) startupOverlay;
        View retry = (View) startupOverlay.getTag();
        for (int i = 0; i < content.getChildCount(); i++) {
            View child = content.getChildAt(i);
            if (child instanceof ProgressBar) child.setVisibility(View.GONE);
        }
        retry.setVisibility(retryable ? View.VISIBLE : View.GONE);
        startupOverlay.setVisibility(View.VISIBLE);
    }

    private void retryWebsite() {
        if (!isActivityActive() || !startupRetryable || webView == null) return;
        initialLoadFailed = false;
        startupMessage.setText("Loading your website…");
        ViewGroup content = (ViewGroup) startupOverlay;
        View retry = (View) startupOverlay.getTag();
        retry.setVisibility(View.GONE);
        for (int i = 0; i < content.getChildCount(); i++) {
            if (content.getChildAt(i) instanceof ProgressBar) content.getChildAt(i).setVisibility(View.VISIBLE);
        }
        hasShownWebsite = false;
        try {
            webView.reload();
        } catch (RuntimeException error) {
            showStartupError("This website could not be opened. Check your connection and try again.");
        }
    }

    private void reloadWebsite() {
        if (!isActivityActive() || webView == null || pullProgress == null) return;
        removePendingTask(hidePullRefreshTask);
        pullProgress.setVisibility(View.VISIBLE);
        try {
            webView.reload();
        } catch (RuntimeException error) {
            pullProgress.setVisibility(View.GONE);
            showStartupError("This website could not be refreshed. Check your connection and try again.");
            return;
        }
        hidePullRefreshTask = () -> {
            hidePullRefreshTask = null;
            if (isActivityActive() && pullProgress != null) {
                pullProgress.setVisibility(View.GONE);
            }
        };
        mainHandler.postDelayed(hidePullRefreshTask, 1200);
    }

    private void updateBackToTop() {
        if (!isActivityActive() || backToTop == null) return;
        boolean enabled = config.optBoolean("enableBackToTop", false)
            && pageCanScroll && pageScrollY > 160 && !websiteHasBackToTop;
        backToTop.setVisibility(enabled ? View.VISIBLE : View.GONE);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void hideFullscreenView() {
        hideFullscreenView(true);
    }

    private void hideFullscreenView(boolean notifyWebView) {
        if (fullscreenView == null) return;
        View oldFullscreenView = fullscreenView;
        fullscreenView = null;
        if (root != null) root.removeView(oldFullscreenView);
        if (webView != null && isActivityActive()) webView.setVisibility(View.VISIBLE);
        if (isActivityActive()) {
            configureSystemBars();
            setRequestedOrientation(previousOrientation);
        }
        WebChromeClient.CustomViewCallback callback = fullscreenCallback;
        fullscreenCallback = null;
        if (notifyWebView && isActivityActive()) safelyHideCustomView(callback);
    }

    private void safelyHideCustomView(WebChromeClient.CustomViewCallback callback) {
        if (callback == null || !isActivityActive()) return;
        try {
            callback.onCustomViewHidden();
        } catch (RuntimeException ignored) {
            // The WebView can already have released its fullscreen callback.
        }
    }

    private void completeFileChooser(Uri[] result, boolean allowDuringDestroy) {
        ValueCallback<Uri[]> callback = fileChooserCallback;
        fileChooserCallback = null;
        if (callback == null || (!allowDuringDestroy && !isActivityActive())) return;
        try {
            callback.onReceiveValue(result);
        } catch (RuntimeException ignored) {
            // Ignore callbacks invalidated by WebView or activity teardown.
        }
    }

    private boolean isActivityActive() {
        return !destroyed && !isFinishing() && !isDestroyed();
    }

    private boolean isCurrentWebView(WebView view) {
        return isActivityActive() && view != null && view == webView;
    }

    private void removePendingTask(Runnable task) {
        if (task != null) mainHandler.removeCallbacks(task);
    }

    private void scheduleHideSplash(WebView view) {
        if (!isCurrentWebView(view) || hasShownWebsite || initialLoadFailed) return;
        removePendingTask(hideSplashTask);
        hideSplashTask = null;
        if (!activityResumed) {
            splashHidePending = true;
            return;
        }
        splashHidePending = false;
        hideSplashTask = () -> {
            hideSplashTask = null;
            if (!isCurrentWebView(view) || initialLoadFailed) return;
            hasShownWebsite = true;
            startupOverlay.setVisibility(View.GONE);
            pageProgress.setVisibility(View.GONE);
        };
        mainHandler.postDelayed(hideSplashTask, 650);
    }

    private final class NativeBridge {
        @JavascriptInterface
        public void downloadFile(String url, String fileName, String mimeType) {
            if (destroyed || url == null || url.trim().isEmpty()) return;
            mainHandler.post(() -> {
                if (!isActivityActive() || !activityResumed) return;
                if (!isAllowedNativeBridgeDownload(url)) {
                    Toast.makeText(MainActivity.this, "This download cannot be started from this page.", Toast.LENGTH_LONG).show();
                    return;
                }
                String userAgent = webView == null ? null : webView.getSettings().getUserAgentString();
                enqueueDownload(url, userAgent, null, mimeType, fileName);
            });
        }

        @JavascriptInterface
        public void postMessage(String message) {
            if (destroyed || message == null || message.length() > MAX_BRIDGE_MESSAGE_LENGTH) return;
            final String type;
            final boolean available;
            final boolean canScroll;
            final int scrollY;
            try {
                JSONObject event = new JSONObject(message);
                type = event.optString("type");
                if ("top".equals(type) || "pull".equals(type)) {
                    Object availableValue = event.opt("available");
                    if (!(availableValue instanceof Boolean)) return;
                    available = (Boolean) availableValue;
                    canScroll = false;
                    scrollY = 0;
                } else if ("scroll".equals(type)) {
                    Object scrollValue = event.opt("y");
                    Object canScrollValue = event.opt("canScroll");
                    if (!(scrollValue instanceof Number) || !(canScrollValue instanceof Boolean)) return;
                    double rawScrollY = ((Number) scrollValue).doubleValue();
                    if (Double.isNaN(rawScrollY) || Double.isInfinite(rawScrollY)) return;
                    available = false;
                    canScroll = (Boolean) canScrollValue;
                    scrollY = (int) Math.max(0, Math.min(1_000_000, Math.round(rawScrollY)));
                } else {
                    return;
                }
            } catch (JSONException | RuntimeException ignored) {
                // Ignore malformed or stale messages from website JavaScript.
                return;
            }
            mainHandler.post(() -> {
                if (!isActivityActive() || !activityResumed) return;
                if ("top".equals(type)) {
                    websiteHasBackToTop = available;
                } else if ("pull".equals(type)) {
                    websiteHasPullToRefresh = available;
                    if (websiteHasPullToRefresh) pullRefreshArmed = false;
                } else if ("scroll".equals(type)) {
                    pageScrollY = scrollY;
                    pageCanScroll = canScroll;
                }
                updateBackToTop();
            });
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQUEST && isActivityActive() && fileChooserCallback != null) {
            Uri[] result = resultCode == RESULT_OK && data != null && data.getData() != null
                ? new Uri[]{data.getData()} : null;
            completeFileChooser(result, false);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (!isActivityActive()) return;
        activityResumed = true;
        WebView.resumeTimers();
        if (webView != null) {
            webView.onResume();
            if (splashHidePending && webView.getProgress() >= 100) {
                scheduleHideSplash(webView);
            }
        }
    }

    @Override
    protected void onPause() {
        activityResumed = false;
        if (webView != null && !destroyed) {
            webView.onPause();
        }
        removePendingTask(hideSplashTask);
        hideSplashTask = null;
        splashHidePending = !hasShownWebsite && !initialLoadFailed;
        removePendingTask(hidePullRefreshTask);
        hidePullRefreshTask = null;
        if (pullProgress != null) pullProgress.setVisibility(View.GONE);
        WebView.pauseTimers();
        super.onPause();
    }

    @Override
    public void onBackPressed() {
        if (!isActivityActive()) {
            super.onBackPressed();
            return;
        }
        if (fullscreenView != null) {
            hideFullscreenView();
            return;
        }
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        activityResumed = false;
        mainHandler.removeCallbacksAndMessages(null);
        hideSplashTask = null;
        hidePullRefreshTask = null;
        splashHidePending = false;
        pendingDownload = null;
        hideFullscreenView(false);
        completeFileChooser(null, true);
        if (webView != null) {
            webView.stopLoading();
            webView.removeJavascriptInterface("WebToApp");
            webView.setDownloadListener(null);
            webView.setWebChromeClient(null);
            webView.setWebViewClient(new WebViewClient());
            webView.onPause();
            if (root != null) root.removeView(webView);
            webView.removeAllViews();
            webView.destroy();
            webView = null;
        }
        root = null;
        super.onDestroy();
    }
}
