package com.neurosync.app.ui.patient;

import android.app.AlarmManager;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.app.TimePickerDialog;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Log;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.FileProvider;
import androidx.fragment.app.Fragment;

import com.google.android.material.materialswitch.MaterialSwitch;
import com.neurosync.app.R;
import com.neurosync.app.data.repository.AlertRepository;
import com.neurosync.app.data.repository.AuthRepository;
import com.neurosync.app.data.repository.CareTeamRepository;
import com.neurosync.app.data.repository.ConsentRepository;
import com.neurosync.app.data.repository.ExportRepository;
import com.neurosync.app.data.repository.RepositoryProvider;
import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseClientProvider;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.notifications.ReminderReceiver;
import com.neurosync.app.ui.auth.LoginActivity;
import com.neurosync.app.ui.auth.SplashActivity;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;

import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.Request;
import okhttp3.Response;
import okio.BufferedSource;

public class ProfileFragment extends Fragment {

    private static final String TAG = "NeuroSyncCarePrivacy";
    private static final String PREF_REMINDER_HOUR = "rehab_reminder_hour";
    private static final String PREF_REMINDER_MINUTE = "rehab_reminder_minute";

    private TextView tvInviteCode, tvReminderTime;
    private LinearLayout llCareTeamList, llAlertsList;
    private MaterialSwitch switchHealthDataConsent, switchAiConsent,
            switchCareTeamConsent, switchNotificationsConsent;
    private RealtimeSubscription consentSubscription;
    private RealtimeSubscription careTeamSubscription;
    private RealtimeSubscription alertsSubscription;
    private boolean applyingConsent;
    private boolean consentLoaded;

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater,
                             @Nullable ViewGroup container,
                             @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_profile, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view,
                              @Nullable Bundle savedInstanceState) {
        tvInviteCode = view.findViewById(R.id.tvInviteCode);
        tvReminderTime = view.findViewById(R.id.tvReminderTime);
        llCareTeamList = view.findViewById(R.id.llCareTeamList);
        llAlertsList = view.findViewById(R.id.llAlertsList);
        switchHealthDataConsent =
                view.findViewById(R.id.switchHealthDataConsent);
        switchAiConsent = view.findViewById(R.id.switchAiConsent);
        switchCareTeamConsent = view.findViewById(R.id.switchCareTeamConsent);
        switchNotificationsConsent =
                view.findViewById(R.id.switchNotificationsConsent);

        restoreReminderTime();
        bindConsentSwitch(switchHealthDataConsent, "health_data");
        bindConsentSwitch(switchAiConsent, "analysis");
        bindConsentSwitch(switchCareTeamConsent,
                "sharing_with_care_team");
        bindConsentSwitch(switchNotificationsConsent, "notifications");

        view.findViewById(R.id.btnGenerateInvite)
                .setOnClickListener(v -> generateInviteCode());
        view.findViewById(R.id.btnRevokeInvite)
                .setOnClickListener(v -> revokeInviteCode());
        view.findViewById(R.id.btnSetReminder)
                .setOnClickListener(v -> pickReminderTime());
        view.findViewById(R.id.btnExportData)
                .setOnClickListener(v -> exportData());
        view.findViewById(R.id.btnChangePassword)
                .setOnClickListener(v -> showChangePasswordDialog());
        view.findViewById(R.id.btnPrivacyPolicy)
                .setOnClickListener(v -> startActivity(
                        new Intent(requireContext(), PrivacyPolicyActivity.class)));
        view.findViewById(R.id.btnMedicalDisclaimer)
                .setOnClickListener(v -> startActivity(
                        new Intent(requireContext(),
                                MedicalDisclaimerActivity.class)));
        view.findViewById(R.id.btnLogout)
                .setOnClickListener(v -> logout());
        view.findViewById(R.id.btnDeleteAccount)
                .setOnClickListener(v -> confirmDeleteAccount());
    }

    @Override
    public void onStart() {
        super.onStart();
        loadConsents();
        loadCareTeam();
        loadInvite();
        loadAlerts();

        consentSubscription =
                RepositoryProvider.consents().subscribe(
                        new ConsentRepository.Callback<
                                SupabaseModels.ConsentResponse>() {
                            @Override
                            public void onSuccess(
                                    SupabaseModels.ConsentResponse response) {
                                renderConsents(response);
                            }

                            @Override
                            public void onError(Exception error) {
                                reportCareError(
                                        "Could not subscribe to consent settings",
                                        error);
                            }
                        },
                        new ConsentRepository.Callback<Exception>() {
                            @Override
                            public void onSuccess(Exception result) {}

                            @Override
                            public void onError(Exception error) {
                                reportCareError(
                                        "Consent subscription failed", error);
                            }
                        }
                );

        careTeamSubscription =
                RepositoryProvider.careTeam().subscribeMembers(
                        new CareTeamRepository.Callback<
                                com.neurosync.app.data.supabase.RealtimeChange>() {
                            @Override
                            public void onSuccess(
                                    com.neurosync.app.data.supabase.RealtimeChange change) {
                                loadCareTeam();
                            }

                            @Override
                            public void onError(Exception error) {
                                reportCareError(
                                        "Care-team subscription failed", error);
                            }
                        },
                        new CareTeamRepository.Callback<Exception>() {
                            @Override
                            public void onSuccess(Exception result) {}

                            @Override
                            public void onError(Exception error) {
                                reportCareError(
                                        "Care-team subscription failed", error);
                            }
                        }
                );

        alertsSubscription =
                RepositoryProvider.alerts().subscribe(
                        new AlertRepository.Callback<
                                SupabaseModels.AlertResponse>() {
                            @Override
                            public void onSuccess(
                                    SupabaseModels.AlertResponse response) {
                                loadAlerts();
                            }

                            @Override
                            public void onError(Exception error) {
                                reportCareError(
                                        "Alert subscription failed", error);
                            }
                        },
                        new AlertRepository.Callback<Exception>() {
                            @Override
                            public void onSuccess(Exception result) {}

                            @Override
                            public void onError(Exception error) {
                                reportCareError(
                                        "Alert subscription failed", error);
                            }
                        }
                );
    }

    @Override
    public void onStop() {
        super.onStop();
        unsubscribe(consentSubscription);
        unsubscribe(careTeamSubscription);
        unsubscribe(alertsSubscription);
        consentSubscription = null;
        careTeamSubscription = null;
        alertsSubscription = null;
    }

    private void loadConsents() {
        RepositoryProvider.consents().get(
                new ConsentRepository.Callback<
                        SupabaseModels.ConsentResponse>() {
                    @Override
                    public void onSuccess(
                            SupabaseModels.ConsentResponse response) {
                        renderConsents(response);
                    }

                    @Override
                    public void onError(Exception error) {
                        reportCareError(
                                "Could not load privacy settings", error);
                    }
                }
        );
    }

    private void renderConsents(SupabaseModels.ConsentResponse response) {
        applyingConsent = true;
        if (response == null) {
            switchHealthDataConsent.setChecked(true);
            switchAiConsent.setChecked(false);
            switchCareTeamConsent.setChecked(false);
            switchNotificationsConsent.setChecked(true);
        } else {
            switchHealthDataConsent.setChecked(response.healthData);
            switchAiConsent.setChecked(response.analysis);
            switchCareTeamConsent.setChecked(
                    response.sharingWithCareTeam);
            switchNotificationsConsent.setChecked(response.notifications);
        }
        applyingConsent = false;
        consentLoaded = true;
        setConsentControlsEnabled(true);
    }

    private void bindConsentSwitch(MaterialSwitch control, String key) {
        control.setOnCheckedChangeListener((button, checked) -> {
            if (applyingConsent || !consentLoaded) return;
            control.setEnabled(false);
            RepositoryProvider.consents().update(
                    key,
                    checked,
                    new ConsentRepository.Callback<Void>() {
                        @Override
                        public void onSuccess(Void result) {
                            control.setEnabled(true);
                            if (isAdded()) {
                                Toast.makeText(
                                        requireContext(),
                                        "Privacy setting saved.",
                                        Toast.LENGTH_SHORT).show();
                            }
                        }

                        @Override
                        public void onError(Exception error) {
                            applyingConsent = true;
                            control.setChecked(!checked);
                            applyingConsent = false;
                            control.setEnabled(true);
                            reportCareError(
                                    "Could not save privacy setting", error);
                        }
                    }
            );
        });
    }

    private void setConsentControlsEnabled(boolean enabled) {
        switchHealthDataConsent.setEnabled(enabled);
        switchAiConsent.setEnabled(enabled);
        switchCareTeamConsent.setEnabled(enabled);
        switchNotificationsConsent.setEnabled(enabled);
    }

    private void loadCareTeam() {
        RepositoryProvider.careTeam().getMembers(
                new CareTeamRepository.Callback<
                        List<CareTeamRepository.Member>>() {
                    @Override
                    public void onSuccess(
                            List<CareTeamRepository.Member> members) {
                        renderCareTeam(members);
                    }

                    @Override
                    public void onError(Exception error) {
                        reportCareError("Could not load care team", error);
                    }
                }
        );
    }

    private void renderCareTeam(List<CareTeamRepository.Member> members) {
        llCareTeamList.removeAllViews();
        if (members.isEmpty()) {
            TextView empty = new TextView(requireContext());
            empty.setText("No linked care-team members.");
            empty.setTextColor(requireContext().getColor(
                    R.color.ns_text_secondary));
            llCareTeamList.addView(empty);
            return;
        }
        for (CareTeamRepository.Member member : members) {
            LinearLayout row = new LinearLayout(requireContext());
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setPadding(0, 8, 0, 8);

            TextView label = new TextView(requireContext());
            label.setLayoutParams(new LinearLayout.LayoutParams(
                    0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            label.setText(member.name + " (" + member.role + ")");
            label.setTextColor(requireContext().getColor(
                    R.color.ns_text_primary));
            row.addView(label);

            com.google.android.material.button.MaterialButton remove =
                    new com.google.android.material.button.MaterialButton(
                            requireContext());
            remove.setText("Remove");
            remove.setOnClickListener(v ->
                    removeCareTeamMember(member.memberId));
            row.addView(remove);
            llCareTeamList.addView(row);
        }
    }

    private void loadInvite() {
        RepositoryProvider.careTeam().getCurrentInvite(
                new CareTeamRepository.Callback<
                        SupabaseModels.InviteCodeResponse>() {
                    @Override
                    public void onSuccess(
                            SupabaseModels.InviteCodeResponse response) {
                        renderInvite(response);
                    }

                    @Override
                    public void onError(Exception error) {
                        reportCareError("Could not load invite code", error);
                    }
                }
        );
    }

    private void renderInvite(SupabaseModels.InviteCodeResponse invite) {
        View revoke = requireView().findViewById(R.id.btnRevokeInvite);
        if (invite == null) {
            tvInviteCode.setText("Invite Code: Not generated");
            revoke.setVisibility(View.GONE);
            return;
        }
        String expiry = "";
        try {
            expiry = " • expires "
                    + new SimpleDateFormat(
                            "dd MMM yyyy HH:mm", Locale.US)
                    .format(java.util.Date.from(
                            java.time.Instant.parse(invite.expiresAt)));
        } catch (Exception ignored) {
            // Keep the code visible when expiry parsing fails.
        }
        tvInviteCode.setText("Invite Code: " + invite.code + expiry);
        revoke.setVisibility(View.VISIBLE);
    }

    private void generateInviteCode() {
        RepositoryProvider.careTeam().generateInvite(
                new CareTeamRepository.Callback<
                        SupabaseModels.CareTeamFunctionResponse>() {
                    @Override
                    public void onSuccess(
                            SupabaseModels.CareTeamFunctionResponse response) {
                        loadInvite();
                        Toast.makeText(
                                requireContext(),
                                "Share code " + response.code
                                        + " with your care team.",
                                Toast.LENGTH_LONG).show();
                    }

                    @Override
                    public void onError(Exception error) {
                        reportCareError("Could not generate invite code", error);
                    }
                }
        );
    }

    private void revokeInviteCode() {
        RepositoryProvider.careTeam().revokeInvite(
                new CareTeamRepository.Callback<
                        SupabaseModels.CareTeamFunctionResponse>() {
                    @Override
                    public void onSuccess(
                            SupabaseModels.CareTeamFunctionResponse response) {
                        loadInvite();
                        Toast.makeText(
                                requireContext(),
                                "Invite code revoked.",
                                Toast.LENGTH_SHORT).show();
                    }

                    @Override
                    public void onError(Exception error) {
                        reportCareError("Could not revoke invite code", error);
                    }
                }
        );
    }

    private void removeCareTeamMember(String memberId) {
        RepositoryProvider.careTeam().removeMember(
                memberId,
                new CareTeamRepository.Callback<Void>() {
                    @Override
                    public void onSuccess(Void result) {
                        loadCareTeam();
                        Toast.makeText(
                                requireContext(),
                                "Care-team member removed.",
                                Toast.LENGTH_SHORT).show();
                    }

                    @Override
                    public void onError(Exception error) {
                        reportCareError(
                                "Could not remove care-team member", error);
                    }
                }
        );
    }

    private void loadAlerts() {
        RepositoryProvider.alerts().getAlerts(
                new AlertRepository.Callback<
                        List<SupabaseModels.AlertResponse>>() {
                    @Override
                    public void onSuccess(
                            List<SupabaseModels.AlertResponse> alerts) {
                        renderAlerts(alerts);
                    }

                    @Override
                    public void onError(Exception error) {
                        reportCareError("Could not load alerts", error);
                    }
                }
        );
    }

    private void renderAlerts(List<SupabaseModels.AlertResponse> alerts) {
        llAlertsList.removeAllViews();
        if (alerts.isEmpty()) {
            TextView empty = new TextView(requireContext());
            empty.setText("No care alerts.");
            empty.setTextColor(requireContext().getColor(
                    R.color.ns_text_secondary));
            llAlertsList.addView(empty);
            return;
        }
        for (SupabaseModels.AlertResponse alert : alerts) {
            LinearLayout row = new LinearLayout(requireContext());
            row.setOrientation(LinearLayout.VERTICAL);
            row.setPadding(0, 8, 0, 8);

            TextView message = new TextView(requireContext());
            message.setText(alert.message);
            message.setTextColor(requireContext().getColor(
                    R.color.ns_text_primary));
            row.addView(message);

            if (!alert.acknowledged) {
                com.google.android.material.button.MaterialButton acknowledge =
                        new com.google.android.material.button.MaterialButton(
                                requireContext());
                acknowledge.setText("Acknowledge");
                acknowledge.setOnClickListener(v ->
                        acknowledgeAlert(alert.id));
                row.addView(acknowledge);
            } else {
                TextView acknowledged = new TextView(requireContext());
                acknowledged.setText("Acknowledged");
                acknowledged.setTextColor(requireContext().getColor(
                        R.color.ns_success));
                row.addView(acknowledged);
            }
            llAlertsList.addView(row);
        }
    }

    private void acknowledgeAlert(String alertId) {
        RepositoryProvider.alerts().acknowledge(
                alertId,
                new AlertRepository.Callback<Void>() {
                    @Override
                    public void onSuccess(Void result) {
                        loadAlerts();
                        Toast.makeText(
                                requireContext(),
                                "Alert acknowledged.",
                                Toast.LENGTH_SHORT).show();
                    }

                    @Override
                    public void onError(Exception error) {
                        reportCareError("Could not acknowledge alert", error);
                    }
                }
        );
    }

    private void logout() {
        RepositoryProvider.auth().signOut(
                new AuthRepository.Callback<Void>() {
                    @Override
                    public void onSuccess(Void result) {
                        startActivity(new Intent(
                                requireContext(), LoginActivity.class));
                        requireActivity().finishAffinity();
                    }

                    @Override
                    public void onError(Exception error) {
                        reportCareError("Could not log out", error);
                    }
                }
        );
    }

    private void showChangePasswordDialog() {
        LinearLayout layout = new LinearLayout(requireContext());
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(48, 24, 48, 12);
        EditText current = new EditText(requireContext());
        current.setHint("Current password");
        current.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        layout.addView(current);
        EditText updated = new EditText(requireContext());
        updated.setHint("New password (at least 8 characters)");
        updated.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        layout.addView(updated);

        new AlertDialog.Builder(requireContext())
                .setTitle("Change Password")
                .setView(layout)
                .setPositiveButton("Change", (dialog, which) -> {
                    String currentPassword = current.getText().toString();
                    String newPassword = updated.getText().toString();
                    if (currentPassword.isEmpty() || newPassword.length() < 8) {
                        Toast.makeText(
                                requireContext(),
                                "Enter your current password and a new password of at least 8 characters.",
                                Toast.LENGTH_LONG).show();
                        return;
                    }
                    RepositoryProvider.auth().updatePassword(
                            currentPassword,
                            newPassword,
                            new AuthRepository.Callback<Void>() {
                                @Override
                                public void onSuccess(Void result) {
                                    Toast.makeText(
                                            requireContext(),
                                            "Password changed.",
                                            Toast.LENGTH_SHORT).show();
                                }

                                @Override
                                public void onError(Exception error) {
                                    reportCareError(
                                            "Could not change password", error);
                                }
                            }
                    );
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void confirmDeleteAccount() {
        LinearLayout layout = new LinearLayout(requireContext());
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(48, 24, 48, 12);
        EditText current = new EditText(requireContext());
        current.setHint("Current password");
        current.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        layout.addView(current);

        new AlertDialog.Builder(requireContext())
                .setTitle("Delete Account & Data?")
                .setMessage(
                        "This permanently deletes your account, data, reports, and exports.")
                .setView(layout)
                .setPositiveButton("Delete Permanently", (dialog, which) -> {
                    String password = current.getText().toString();
                    if (password.isEmpty()) {
                        Toast.makeText(
                                requireContext(),
                                "Enter your current password.",
                                Toast.LENGTH_LONG).show();
                        return;
                    }
                    RepositoryProvider.auth().deleteAccount(
                            password,
                            new AuthRepository.Callback<Void>() {
                                @Override
                                public void onSuccess(Void result) {
                                    startActivity(new Intent(
                                            requireContext(), LoginActivity.class));
                                    requireActivity().finishAffinity();
                                }

                                @Override
                                public void onError(Exception error) {
                                    reportCareError(
                                            "Account deletion failed", error);
                                }
                            }
                    );
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void exportData() {
        View exportButton = getView() != null
                ? getView().findViewById(R.id.btnExportData) : null;
        if (exportButton != null) exportButton.setEnabled(false);
        RepositoryProvider.exports().exportData(
                new ExportRepository.Callback<
                        SupabaseModels.ExportResponse>() {
                    @Override
                    public void onSuccess(
                            SupabaseModels.ExportResponse response) {
                        downloadExport(response.signedUrl,
                                response.fileName, exportButton);
                    }

                    @Override
                    public void onError(Exception error) {
                        if (exportButton != null) exportButton.setEnabled(true);
                        reportCareError("Export failed", error);
                    }
                }
        );
    }

    private void downloadExport(String signedUrl, String fileName,
                                View exportButton) {
        Request request = new Request.Builder().url(signedUrl).build();
        SupabaseClientProvider.httpClient().newCall(request)
                .enqueue(new Callback() {
                    @Override
                    public void onFailure(Call call, IOException error) {
                        if (isAdded()) {
                            requireActivity().runOnUiThread(() -> {
                                if (exportButton != null) {
                                    exportButton.setEnabled(true);
                                }
                                reportCareError(
                                        "Could not download export", error);
                            });
                        }
                    }

                    @Override
                    public void onResponse(Call call, Response response)
                            throws IOException {
                        if (!response.isSuccessful()
                                || response.body() == null) {
                            throw new IOException(
                                    "Export download failed with HTTP "
                                            + response.code());
                        }
                        byte[] bytes;
                        try (BufferedSource source =
                                     response.body().source()) {
                            bytes = source.readByteArray();
                        }
                        Uri uri = saveExportFile(
                                fileName == null
                                        ? "neurosync-export.json" : fileName,
                                bytes
                        );
                        if (isAdded()) {
                            requireActivity().runOnUiThread(() -> {
                                if (exportButton != null) {
                                    exportButton.setEnabled(true);
                                }
                                shareExport(uri);
                            });
                        }
                    }
                });
    }

    private Uri saveExportFile(String fileName, byte[] bytes)
            throws IOException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
            values.put(MediaStore.Downloads.MIME_TYPE, "application/json");
            values.put(
                    MediaStore.Downloads.RELATIVE_PATH,
                    Environment.DIRECTORY_DOWNLOADS + "/NeuroSync");
            Uri uri = requireContext().getContentResolver().insert(
                    MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) {
                throw new IOException("Downloads could not create the file.");
            }
            try (OutputStream output =
                         requireContext().getContentResolver()
                                 .openOutputStream(uri, "w")) {
                if (output == null) {
                    throw new IOException("Downloads could not open the file.");
                }
                output.write(bytes);
                return uri;
            } catch (IOException error) {
                requireContext().getContentResolver().delete(uri, null, null);
                throw error;
            }
        }

        File external = requireContext().getExternalFilesDir(
                Environment.DIRECTORY_DOWNLOADS);
        if (external == null) {
            throw new IOException("Downloads storage is unavailable.");
        }
        File folder = new File(external, "NeuroSync");
        if (!folder.exists() && !folder.mkdirs()) {
            throw new IOException("Could not create Downloads folder.");
        }
        File file = new File(folder, fileName);
        try (FileOutputStream output = new FileOutputStream(file)) {
            output.write(bytes);
        }
        return FileProvider.getUriForFile(
                requireContext(),
                requireContext().getPackageName() + ".fileprovider",
                file
        );
    }

    private void shareExport(Uri uri) {
        Intent share = new Intent(Intent.ACTION_SEND);
        share.setType("application/json");
        share.putExtra(Intent.EXTRA_SUBJECT, "NeuroSync Health Data Export");
        share.putExtra(Intent.EXTRA_STREAM, uri);
        share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Toast.makeText(
                requireContext(),
                "Export saved to Downloads.",
                Toast.LENGTH_LONG).show();
        startActivity(Intent.createChooser(share, "Share Health Data Export"));
    }

    private void pickReminderTime() {
        Calendar now = Calendar.getInstance();
        new TimePickerDialog(
                requireContext(),
                (view, hourOfDay, minute) -> {
                    Calendar target = Calendar.getInstance();
                    target.set(Calendar.HOUR_OF_DAY, hourOfDay);
                    target.set(Calendar.MINUTE, minute);
                    target.set(Calendar.SECOND, 0);
                    if (target.before(now)) {
                        target.add(Calendar.DAY_OF_MONTH, 1);
                    }
                    Intent intent = new Intent(
                            requireContext(), ReminderReceiver.class);
                    PendingIntent pending = PendingIntent.getBroadcast(
                            requireContext(),
                            2001,
                            intent,
                            PendingIntent.FLAG_UPDATE_CURRENT
                                    | PendingIntent.FLAG_IMMUTABLE
                    );
                    AlarmManager alarm = (AlarmManager)
                            requireContext().getSystemService(
                                    Context.ALARM_SERVICE);
                    if (alarm == null) {
                        Toast.makeText(
                                requireContext(),
                                "Reminder service is unavailable.",
                                Toast.LENGTH_LONG).show();
                        return;
                    }
                    alarm.setRepeating(
                            AlarmManager.RTC_WAKEUP,
                            target.getTimeInMillis(),
                            AlarmManager.INTERVAL_DAY,
                            pending
                    );
                    requireContext().getSharedPreferences(
                                    SplashActivity.PREFS_NAME,
                                    Context.MODE_PRIVATE)
                            .edit()
                            .putInt(PREF_REMINDER_HOUR, hourOfDay)
                            .putInt(PREF_REMINDER_MINUTE, minute)
                            .apply();
                    tvReminderTime.setText(String.format(
                            Locale.US,
                            "Daily at %02d:%02d",
                            hourOfDay,
                            minute));
                },
                now.get(Calendar.HOUR_OF_DAY),
                now.get(Calendar.MINUTE),
                true
        ).show();
    }

    private void restoreReminderTime() {
        android.content.SharedPreferences prefs =
                requireContext().getSharedPreferences(
                        SplashActivity.PREFS_NAME, Context.MODE_PRIVATE);
        if (prefs.contains(PREF_REMINDER_HOUR)
                && prefs.contains(PREF_REMINDER_MINUTE)) {
            tvReminderTime.setText(String.format(
                    Locale.US,
                    "Daily at %02d:%02d",
                    prefs.getInt(PREF_REMINDER_HOUR, 0),
                    prefs.getInt(PREF_REMINDER_MINUTE, 0)
            ));
        }
    }

    private void reportCareError(String message, Exception error) {
        Log.e(TAG, message, error);
        if (isAdded()) {
            Toast.makeText(
                    requireContext(),
                    message + ": " + error.getLocalizedMessage(),
                    Toast.LENGTH_LONG).show();
        }
    }

    private void unsubscribe(RealtimeSubscription subscription) {
        if (subscription != null) subscription.unsubscribe();
    }
}
