package com.thevirtualcircle.monitor;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.DateFormat;
import java.util.Date;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Three websites: is each one up, and one tap to its private pages. Pages open in the phone's browser, which keeps the sign-in. */
public class MainActivity extends Activity {
    static final int NAVY = 0xFF0F1B4D, GOLD = 0xFFF2B705, CREAM = 0xFFFFFCF0, GREEN = 0xFF167A3E, RED = 0xFFB3261E, GREY = 0xFF55597A;
    static final String CIRCLE = "https://thevirtualcircle.pages.dev", BOOTCAMP = "https://thevirtualcirclelms.thevirtualcircle.workers.dev", LATTIVO = "https://lattivo.pages.dev";
    static final String[][] SITES = {
        { "The Virtual Circle", CIRCLE, "Members", "/admin.html#people", "Money", "/admin.html#fin", "Rank requests", "/admin.html#kyc", "Settings", "/admin.html#settings", "Open website", "/" },
        { "VA Bootcamp", BOOTCAMP, "Live monitor", "/monitor.html", "Dashboard", "/core.html#master", "Registrations", "/core.html#registrations", "Finance", "/core.html#finance-monitor", "Members", "/core.html#members", "Open website", "/index.html?stay=1" },
        { "Lattivo", LATTIVO, "Studio", "/studio.html", "Open website", "/" },
    };
    private final TextView[] status = new TextView[SITES.length];
    private TextView when;
    private ExecutorService pool;
    private int round;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        pool = Executors.newFixedThreadPool(SITES.length);
        ScrollView page = new ScrollView(this); page.setBackgroundColor(CREAM); page.setFillViewport(true);
        LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL);
        // Android 15 draws behind the status bar: keep clear of it.
        col.setOnApplyWindowInsetsListener((v, in) -> { v.setPadding(dp(18), dp(18) + in.getSystemWindowInsetTop(), dp(18), dp(18) + in.getSystemWindowInsetBottom()); return in; });
        col.setPadding(dp(18), dp(18), dp(18), dp(18));
        col.addView(text("Circle Monitor", 30, NAVY, true));
        when = text("Checking your websites…", 15, GREY, false); col.addView(when);
        for (int i = 0; i < SITES.length; i++) col.addView(card(i));
        Button again = button("Check again", NAVY, Color.WHITE); again.setOnClickListener(v -> check()); col.addView(again, room(14));
        col.addView(text("Sign in once on each page. Your browser remembers you after that.", 14, GREY, false), room(12));
        page.addView(col); setContentView(page);
        getWindow().setStatusBarColor(CREAM); page.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
    }

    @Override protected void onResume() { super.onResume(); check(); }
    @Override protected void onDestroy() { pool.shutdownNow(); super.onDestroy(); }

    private View card(int i) {
        String[] s = SITES[i];
        LinearLayout c = new LinearLayout(this); c.setOrientation(LinearLayout.VERTICAL); c.setPadding(dp(16), dp(14), dp(16), dp(16));
        GradientDrawable g = new GradientDrawable(); g.setColor(Color.WHITE); g.setCornerRadius(dp(18)); g.setStroke(dp(2), GOLD); c.setBackground(g);
        c.addView(text(s[0], 22, NAVY, true));
        status[i] = text("Checking…", 16, GREY, true); c.addView(status[i]);
        for (int k = 2; k < s.length; k += 4) {
            LinearLayout row = new LinearLayout(this);
            for (int n = k; n < k + 4 && n < s.length; n += 2) {
                String url = s[1] + s[n + 1]; Button b = button(s[n], n == 2 ? GOLD : 0xFFE9ECFA, NAVY); b.setOnClickListener(v -> open(url));
                LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1); p.setMargins(dp(3), dp(6), dp(3), 0); row.addView(b, p);
            }
            c.addView(row);
        }
        c.setLayoutParams(room(16)); return c;
    }

    /** Asks each website for its front page. Only the newest round may write its answer. */
    private void check() {
        final int mine = ++round; when.setText("Checking your websites…");
        for (int i = 0; i < SITES.length; i++) {
            final int n = i; status[n].setText("Checking…"); status[n].setTextColor(GREY);
            pool.execute(() -> {
                int code = 0; long from = System.nanoTime(); HttpURLConnection c = null;
                try { c = (HttpURLConnection) new URL(SITES[n][1] + "/").openConnection(); c.setConnectTimeout(12000); c.setReadTimeout(12000); c.setUseCaches(false); code = c.getResponseCode(); }
                catch (Exception e) { code = 0; } finally { if (c != null) c.disconnect(); }
                final int got = code; final double secs = (System.nanoTime() - from) / 1e9;
                runOnUiThread(() -> {
                    if (mine != round || isDestroyed()) return;
                    boolean up = got >= 200 && got < 400;
                    status[n].setText(up ? String.format("● Online, answered in %.1f seconds", secs) : got == 0 ? "● No answer. Check your internet, then try again" : "● Problem: the website answered with error " + got);
                    status[n].setTextColor(up ? GREEN : RED);
                    when.setText("Last checked at " + DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date()));
                });
            });
        }
    }

    /** A browser tab inside the app, in the site's navy. The empty session is what asks the browser for one. */
    private void open(String url) {
        Bundle x = new Bundle(); x.putBinder("android.support.customtabs.extra.SESSION", null);
        x.putInt("android.support.customtabs.extra.TOOLBAR_COLOR", NAVY); x.putInt("android.support.customtabs.extra.TITLE_VISIBILITY", 1);
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).putExtras(x)); }
        catch (ActivityNotFoundException e) { Toast.makeText(this, "Install a browser such as Chrome first.", Toast.LENGTH_LONG).show(); }
    }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private LinearLayout.LayoutParams room(int top) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT); p.topMargin = dp(top); return p; }
    private TextView text(String t, int size, int color, boolean bold) { TextView v = new TextView(this); v.setText(t); v.setTextSize(size); v.setTextColor(color); if (bold) v.setTypeface(Typeface.DEFAULT_BOLD); return v; }
    private Button button(String t, int back, int front) {
        Button b = new Button(this); b.setText(t); b.setAllCaps(false); b.setTextSize(16); b.setTextColor(front); b.setTypeface(Typeface.DEFAULT_BOLD); b.setGravity(Gravity.CENTER); b.setMinHeight(dp(50)); b.setStateListAnimator(null);
        GradientDrawable g = new GradientDrawable(); g.setColor(back); g.setCornerRadius(dp(12)); b.setBackground(g); return b;
    }
}
