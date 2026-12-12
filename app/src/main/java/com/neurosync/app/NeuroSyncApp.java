package com.neurosync.app;

import android.app.Application;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.os.Build;

import com.neurosync.app.data.repository.RepositoryProvider;

public class NeuroSyncApp extends Application {

    @Override
    public void onCreate() {
        super.onCreate();
        RepositoryProvider.init(this);
        createNotificationChannel();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            String channelId = getString(R.string.default_notification_channel_id);
            NotificationChannel channel = new NotificationChannel(
                    channelId,
                    "Rehab Reminders & Alerts",
                    NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Daily exercise reminders, missed-session nudges, and plateau alerts.");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }
}
