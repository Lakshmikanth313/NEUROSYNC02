package com.neurosync.app.ui.auth;

import android.content.Intent;
import android.os.Bundle;


import com.google.android.material.button.MaterialButton;
import com.google.android.material.checkbox.MaterialCheckBox;
import com.neurosync.app.R;
import com.neurosync.app.ui.common.BaseNeuroSyncActivity;

public class ConsentActivity extends BaseNeuroSyncActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_consent);

        MaterialCheckBox cbConsent = findViewById(R.id.cbConsent);
        MaterialButton btnContinue = findViewById(R.id.btnContinue);

        cbConsent.setOnCheckedChangeListener((buttonView, isChecked) -> btnContinue.setEnabled(isChecked));

        btnContinue.setOnClickListener(v -> {
            getSharedPreferences(SplashActivity.PREFS_NAME, MODE_PRIVATE)
                    .edit()
                    .putBoolean(SplashActivity.KEY_CONSENT_ACCEPTED, true)
                    .apply();
            startActivity(new Intent(this, LoginActivity.class));
            finish();
        });
    }
}
