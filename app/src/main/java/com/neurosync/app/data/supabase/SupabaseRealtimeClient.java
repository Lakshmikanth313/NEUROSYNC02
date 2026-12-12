package com.neurosync.app.data.supabase;

import com.neurosync.app.BuildConfig;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okio.ByteString;

public final class SupabaseRealtimeClient {

    private static final OkHttpClient HTTP_CLIENT = new OkHttpClient.Builder()
            .pingInterval(25, TimeUnit.SECONDS)
            .build();
    private static final ScheduledExecutorService HEARTBEAT =
            Executors.newScheduledThreadPool(1);

    private SupabaseRealtimeClient() {}

    public static RealtimeSubscription subscribe(
            String table,
            String patientId,
            RealtimeSubscription.Callback callback) {
        return subscribe(table, "patient_id", patientId,
                    null, callback);
    }

    public static RealtimeSubscription subscribe(
            String table,
            String filterColumn,
            String filterValue,
            RealtimeSubscription.Callback callback) {
        return subscribe(table, filterColumn, filterValue, null, callback);
    }

    public static RealtimeSubscription subscribe(
            String table,
            String filterColumn,
            String filterValue,
            String accessToken,
            RealtimeSubscription.Callback callback) {
        return new Subscription(
                table, filterColumn, filterValue, accessToken, callback);
    }

    private static final class Subscription implements RealtimeSubscription {

        private final String table;
        private final String filterColumn;
        private final String filterValue;
        private final String accessToken;
        private final RealtimeSubscription.Callback callback;
        private final AtomicInteger refCounter = new AtomicInteger(1);
        private WebSocket webSocket;
        private boolean unsubscribed;

        Subscription(String table, String filterColumn, String filterValue,
                     String accessToken,
                     RealtimeSubscription.Callback callback) {
            this.table = table;
            this.filterColumn = filterColumn;
            this.filterValue = filterValue;
            this.accessToken = accessToken;
            this.callback = callback;
            connect();
        }

        private void connect() {
            String url;
            try {
                String base = BuildConfig.SUPABASE_URL
                        .replaceFirst("^https://", "wss://")
                        .replaceFirst("^http://", "ws://");
                url = base + "/realtime/v1/websocket?apikey="
                        + URLEncoder.encode(
                                BuildConfig.SUPABASE_ANON_KEY,
                                StandardCharsets.UTF_8.name())
                        + "&vsn=1.0.0";
            } catch (Exception error) {
                callback.onError(error);
                return;
            }

            Request request = new Request.Builder().url(url).build();
            webSocket = HTTP_CLIENT.newWebSocket(
                    request,
                    new WebSocketListener() {
                        @Override
                        public void onOpen(WebSocket socket, Response response) {
                            if (unsubscribed) {
                                socket.close(1000, "Unsubscribed");
                                return;
                            }
                            sendJoin(socket);
                            scheduleHeartbeat(socket);
                        }

                        @Override
                        public void onMessage(WebSocket socket, String text) {
                            handleMessage(text);
                        }

                        @Override
                        public void onMessage(WebSocket socket, ByteString bytes) {
                            handleMessage(bytes.utf8());
                        }

                        @Override
                        public void onFailure(WebSocket socket,
                                              Throwable t,
                                              Response response) {
                            if (!unsubscribed) {
                                callback.onError(new Exception(
                                        "Supabase Realtime connection failed.",
                                        t));
                            }
                        }

                        @Override
                        public void onClosed(WebSocket socket,
                                             int code,
                                             String reason) {
                            if (!unsubscribed && code != 1000) {
                                callback.onError(new Exception(
                                        "Supabase Realtime closed unexpectedly."));
                            }
                        }
                    }
            );
        }

        private void sendJoin(WebSocket socket) {
            Map<String, Object> change = new HashMap<>();
            change.put("event", "*");
            change.put("schema", "public");
            change.put("table", table);
            change.put("filter", filterColumn + "=eq." + filterValue);

            Map<String, Object> config = new HashMap<>();
            config.put("postgres_changes",
                    new Object[]{change});

            Map<String, Object> payload = new HashMap<>();
            payload.put("config", config);
            if (accessToken != null && !accessToken.trim().isEmpty()) {
                payload.put("access_token", accessToken);
            }

            Map<String, Object> message = new HashMap<>();
            message.put("topic", "realtime:public:" + table);
            message.put("event", "phx_join");
            message.put("payload", payload);
            message.put("ref", String.valueOf(refCounter.getAndIncrement()));

            socket.send(SupabaseClientProvider.gson().toJson(message));
        }

        private void scheduleHeartbeat(WebSocket socket) {
            HEARTBEAT.scheduleAtFixedRate(() -> {
                if (unsubscribed || socket == null) return;
                Map<String, Object> heartbeat = new HashMap<>();
                heartbeat.put("topic", "phoenix");
                heartbeat.put("event", "heartbeat");
                heartbeat.put("payload", new HashMap<String, Object>());
                heartbeat.put("ref", String.valueOf(refCounter.getAndIncrement()));
                socket.send(SupabaseClientProvider.gson().toJson(heartbeat));
            }, 25, 25, TimeUnit.SECONDS);
        }

        private void handleMessage(String text) {
            try {
                Map<?, ?> root = SupabaseClientProvider.gson().fromJson(
                        text, Map.class);
                if (root == null) return;
                Object event = root.get("event");
                Object payloadObject = root.get("payload");
                if ("phx_error".equals(event)) {
                    callback.onError(new Exception(
                            "Supabase Realtime rejected the subscription."));
                    return;
                }
                if ("phx_reply".equals(event)
                        && payloadObject instanceof Map) {
                    Map<?, ?> reply = (Map<?, ?>) payloadObject;
                    if ("error".equals(reply.get("status"))) {
                        callback.onError(new Exception(
                                "Supabase Realtime join failed: "
                                        + String.valueOf(reply.get("response"))));
                    }
                    return;
                }
                if (!"postgres_changes".equals(event)) return;
                if (!(payloadObject instanceof Map)) return;
                Object dataObject = ((Map<?, ?>) payloadObject).get("data");
                if (!(dataObject instanceof Map)) return;

                Map<?, ?> data = (Map<?, ?>) dataObject;
                String eventType = data.get("eventType") instanceof String
                        ? (String) data.get("eventType") : "UNKNOWN";
                Map<String, Object> record = mapValue(data.get("new"));
                Map<String, Object> oldRecord = mapValue(data.get("old"));
                callback.onChange(new RealtimeChange(
                        eventType, record, oldRecord));
            } catch (Exception error) {
                callback.onError(error);
            }
        }

        @SuppressWarnings("unchecked")
        private Map<String, Object> mapValue(Object value) {
            if (!(value instanceof Map)) return null;
            return (Map<String, Object>) value;
        }

        @Override
        public void unsubscribe() {
            if (unsubscribed) return;
            unsubscribed = true;
            if (webSocket != null) {
                Map<String, Object> leave = new HashMap<>();
                leave.put("topic", "realtime:public:" + table);
                leave.put("event", "phx_leave");
                leave.put("payload", new HashMap<String, Object>());
                leave.put("ref", String.valueOf(refCounter.getAndIncrement()));
                webSocket.send(SupabaseClientProvider.gson().toJson(leave));
                webSocket.close(1000, "Unsubscribed");
            }
        }
    }
}
