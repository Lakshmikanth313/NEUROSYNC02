package com.neurosync.app.utils;

import com.github.mikephil.charting.formatter.ValueFormatter;

public class RecoveryXAxisValueFormatter extends ValueFormatter {

    @Override
    public String getFormattedValue(float value) {
        int index = Math.round(value);
        if (index <= 0) return "Baseline";
        return "Wk " + index;
    }
}
