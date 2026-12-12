package com.neurosync.app.ui.auth;

import android.content.Intent;
import android.os.Bundle;
import android.widget.Toast;

import com.google.android.material.button.MaterialButton;
import com.neurosync.app.R;
import com.neurosync.app.ui.common.BaseNeuroSyncActivity;

public class EmailConfirmedActivity extends BaseNeuroSyncActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_email_confirmed);

        MaterialButton openLogin = findViewById(R.id.btnEmailConfirmedLogin);
        openLogin.setOnClickListener(v -> {
            Toast.makeText(
                    this,
                    "Email confirmed. Sign in to continue.",
                    Toast.LENGTH_LONG).show();
            startActivity(new Intent(this, LoginActivity.class));
            finishAffinity();
        });
    }
}
