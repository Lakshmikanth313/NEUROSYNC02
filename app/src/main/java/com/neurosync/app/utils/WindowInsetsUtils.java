package com.neurosync.app.utils;

import android.view.View;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

public final class WindowInsetsUtils {

    private WindowInsetsUtils() {}

    public static void applySystemBars(View view) {
        if (view == null) return;

        final int originalLeft = view.getPaddingLeft();
        final int originalTop = view.getPaddingTop();
        final int originalRight = view.getPaddingRight();
        final int originalBottom = view.getPaddingBottom();

        ViewCompat.setOnApplyWindowInsetsListener(view, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            v.setPadding(
                    originalLeft + bars.left,
                    originalTop + bars.top,
                    originalRight + bars.right,
                    originalBottom + bars.bottom
            );
            return insets;
        });
        ViewCompat.requestApplyInsets(view);
    }
}
