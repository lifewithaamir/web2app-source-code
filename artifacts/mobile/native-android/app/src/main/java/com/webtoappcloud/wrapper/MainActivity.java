package com.webtoappcloud.wrapper;

import android.app.Activity;
import android.app.DownloadManager;
import android.Manifest;
import android.content.ActivityNotFoundException;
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

import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final int FILE_CHOOSER_REQUEST = 4107;
    private static final int DOWNLOAD_PERMISSION_REQUEST = 4108;
    private static final int PULL_REFRESH_DISTANCE_DP = 96;
    private static final String PWA_AND_PAGE_BRIDGE = ""
        + "(function(){"
        + "if(window.__webToAppCloudNativeBridgeInstalled)return;"
        + "window.__webToAppCloudNativeBridgeInstalled=true;"
        + "window.__WEBTOAPPCLOUD_NATIVE_APP__=true;"
        + "window.__WEBTOAPPCLOUD_DISABLE_PWA_INSTALL_PROMPT__=true;"
        + "window.addEventListener('beforeinstallprompt',function(e){"
        + "if(e&&e.preventDefault)e.preventDefault();"
        + "if(e&&e.stopImmediatePropagation)e.stopImmediatePropagation();"
        + "},true);"
        + "var lastTop=null,lastPull=null,lastScroll=null;"
        + "function visible(el){var s=getComputedStyle(el),r=el.getBoundingClientRect();"
        + "return s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity||1)>.01&&r.width>0&&r.height>0;}"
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
        + "function report(){if(!window.WebToApp||!window.WebToApp.postMessage)return;"
        + "var top=hasTop(),pull=hasPull(),y=window.pageYOffset||document.documentElement.scrollTop||document.body.scrollTop||0;"
        + "var can=document.documentElement.scrollHeight>window.innerHeight+24;"
        + "if(top!==lastTop){lastTop=top;window.WebToApp.postMessage(JSON.stringify({type:'top',available:top}));}"
        + "if(pull!==lastPull){lastPull=pull;window.WebToApp.postMessage(JSON.stringify({type:'pull',available:pull}));}"
        + "var s=Math.round(y)+':'+can;if(s!==lastScroll){lastScroll=s;"
        + "window.WebToApp.postMessage(JSON.stringify({type:'scroll',y:y,canScroll:can}));}}"
        + "window.addEventListener('scroll',report,{passive:true});window.addEventListener('resize',report);"
        + "new MutationObserver(report).observe(document.documentElement,{childList:true,subtree:true,attributes:true,"
        + "attributeFilter:['id','class','style','aria-label','title','href','data-testid','data-pull-to-refresh','data-webtoapp-pull-to-refresh']});"
        + "setTimeout(report,0);setTimeout(report,600);setTimeout(report,1500);"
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
    private boolean documentStartScriptInstalled;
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
        config = loadConfig();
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

        String websiteUrl = config.optString("websiteUrl", "https://webtoappcloud.com/");
        if (!websiteUrl.startsWith("https://") && !websiteUrl.startsWith("http://")) {
            showStartupError("This app has an invalid website address.");
            return;
        }
        webView.loadUrl(websiteUrl);
    }

    private JSONObject loadConfig() {
        try (InputStream input = getAssets().open("web2app-config.json")) {
            byte[] bytes = new byte[input.available()];
            int read = input.read(bytes);
            return new JSONObject(new String(bytes, 0, Math.max(0, read), "UTF-8"));
        } catch (IOException | JSONException error) {
            return new JSONObject();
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
                if (hideSplashTask != null) mainHandler.removeCallbacks(hideSplashTask);
                if (!hasShownWebsite) initialLoadFailed = false;
                pageProgress.setProgress(0);
                pageProgress.setVisibility(View.VISIBLE);
                if (!hasShownWebsite) startupOverlay.setVisibility(View.VISIBLE);
                if (!documentStartScriptInstalled) {
                    view.evaluateJavascript(PWA_AND_PAGE_BRIDGE, null);
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                CookieManager.getInstance().flush();
                if (!documentStartScriptInstalled) {
                    view.evaluateJavascript(PWA_AND_PAGE_BRIDGE, null);
                }
                if (initialLoadFailed && !hasShownWebsite) return;
                if (!hasShownWebsite) {
                    hideSplashTask = () -> {
                        hasShownWebsite = true;
                        startupOverlay.setVisibility(View.GONE);
                        pageProgress.setVisibility(View.GONE);
                    };
                    mainHandler.postDelayed(hideSplashTask, 650);
                }
                view.evaluateJavascript("window.dispatchEvent(new Event('resize'));", null);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return openUrl(request.getUrl().toString());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return openUrl(url);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && request.isForMainFrame() && !hasShownWebsite) {
                    if (hideSplashTask != null) mainHandler.removeCallbacks(hideSplashTask);
                    hideSplashTask = null;
                    showStartupError("We could not load this website. Check your connection and try again.");
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int progress) {
                pageProgress.setProgress(progress);
                pageProgress.setVisibility(progress >= 100 ? View.GONE : View.VISIBLE);
            }

            @Override
            public boolean onShowFileChooser(
                WebView view, ValueCallback<Uri[]> callback, FileChooserParams params
            ) {
                if (fileChooserCallback != null) fileChooserCallback.onReceiveValue(null);
                fileChooserCallback = callback;
                Intent picker = params.createIntent();
                try {
                    startActivityForResult(picker, FILE_CHOOSER_REQUEST);
                    return true;
                } catch (ActivityNotFoundException error) {
                    fileChooserCallback = null;
                    callback.onReceiveValue(null);
                    Toast.makeText(MainActivity.this, "No file picker is available.", Toast.LENGTH_SHORT).show();
                    return false;
                }
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullscreenView != null) {
                    callback.onCustomViewHidden();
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
                hideFullscreenView();
            }
        });

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(
                String url, String userAgent, String contentDisposition, String mimeType, long contentLength
            ) {
                enqueueDownload(url, userAgent, contentDisposition, mimeType);
            }
        });
        root.addView(webView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ));
    }

    private boolean openUrl(String url) {
        Uri uri = Uri.parse(url);
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        if ("http".equals(scheme) || "https".equals(scheme)) return false;
        if ("about".equals(scheme) || "blob".equals(scheme) || "data".equals(scheme)) return false;
        if ("file".equals(scheme) || "content".equals(scheme) || "javascript".equals(scheme)) return true;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException ignored) {
            Toast.makeText(this, "No app can open this link.", Toast.LENGTH_SHORT).show();
        }
        return true;
    }

    private void enqueueDownload(String url, String userAgent, String contentDisposition, String mimeType) {
        enqueueDownload(url, userAgent, contentDisposition, mimeType, null);
    }

    private void enqueueDownload(
        String url, String userAgent, String contentDisposition, String mimeType, String requestedFileName
    ) {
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
        if (webView == null || webView.getUrl() == null) return false;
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
        if (requestCode != DOWNLOAD_PERMISSION_REQUEST) return;
        PendingDownload download = pendingDownload;
        pendingDownload = null;
        if (download == null) return;
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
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
        backToTop.setOnClickListener(view ->
            webView.evaluateJavascript("window.scrollTo({top:0,behavior:'smooth'});true;", null)
        );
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
        if (startupMessage == null || startupOverlay == null) return;
        initialLoadFailed = true;
        startupMessage.setText(message);
        ViewGroup content = (ViewGroup) startupOverlay;
        View retry = (View) startupOverlay.getTag();
        for (int i = 0; i < content.getChildCount(); i++) {
            View child = content.getChildAt(i);
            if (child instanceof ProgressBar) child.setVisibility(View.GONE);
        }
        retry.setVisibility(View.VISIBLE);
        startupOverlay.setVisibility(View.VISIBLE);
    }

    private void retryWebsite() {
        initialLoadFailed = false;
        startupMessage.setText("Loading your website…");
        ViewGroup content = (ViewGroup) startupOverlay;
        View retry = (View) startupOverlay.getTag();
        retry.setVisibility(View.GONE);
        for (int i = 0; i < content.getChildCount(); i++) {
            if (content.getChildAt(i) instanceof ProgressBar) content.getChildAt(i).setVisibility(View.VISIBLE);
        }
        hasShownWebsite = false;
        webView.reload();
    }

    private void reloadWebsite() {
        pullProgress.setVisibility(View.VISIBLE);
        webView.reload();
        mainHandler.postDelayed(() -> pullProgress.setVisibility(View.GONE), 1200);
    }

    private void updateBackToTop() {
        boolean enabled = config.optBoolean("enableBackToTop", false)
            && pageCanScroll && pageScrollY > 160 && !websiteHasBackToTop;
        backToTop.setVisibility(enabled ? View.VISIBLE : View.GONE);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void hideFullscreenView() {
        if (fullscreenView == null) return;
        root.removeView(fullscreenView);
        fullscreenView = null;
        webView.setVisibility(View.VISIBLE);
        configureSystemBars();
        setRequestedOrientation(previousOrientation);
        WebChromeClient.CustomViewCallback callback = fullscreenCallback;
        fullscreenCallback = null;
        if (callback != null) callback.onCustomViewHidden();
    }

    private final class NativeBridge {
        @JavascriptInterface
        public void downloadFile(String url, String fileName, String mimeType) {
            mainHandler.post(() -> {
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
            mainHandler.post(() -> {
                try {
                    JSONObject event = new JSONObject(message);
                    String type = event.optString("type");
                    if ("top".equals(type)) {
                        websiteHasBackToTop = event.optBoolean("available");
                    } else if ("pull".equals(type)) {
                        websiteHasPullToRefresh = event.optBoolean("available");
                        if (websiteHasPullToRefresh) pullRefreshArmed = false;
                    } else if ("scroll".equals(type)) {
                        pageScrollY = event.optInt("y");
                        pageCanScroll = event.optBoolean("canScroll");
                    }
                    updateBackToTop();
                } catch (JSONException ignored) {
                    // Ignore unexpected messages from website code.
                }
            });
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQUEST && fileChooserCallback != null) {
            Uri[] result = resultCode == RESULT_OK && data != null && data.getData() != null
                ? new Uri[]{data.getData()} : null;
            fileChooserCallback.onReceiveValue(result);
            fileChooserCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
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
        if (hideSplashTask != null) mainHandler.removeCallbacks(hideSplashTask);
        if (fullscreenView != null) hideFullscreenView();
        if (fileChooserCallback != null) {
            fileChooserCallback.onReceiveValue(null);
            fileChooserCallback = null;
        }
        if (webView != null) {
            webView.stopLoading();
            webView.removeJavascriptInterface("WebToApp");
            webView.destroy();
        }
        super.onDestroy();
    }
}
