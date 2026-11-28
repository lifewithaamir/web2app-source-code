-keepattributes *Annotation*

-keep class com.webtoappcloud.wrapper.MainActivity$NativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}

-keepclassmembers class com.webtoappcloud.wrapper.MainActivity$NativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
