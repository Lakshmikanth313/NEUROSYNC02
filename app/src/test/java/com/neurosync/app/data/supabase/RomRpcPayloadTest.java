package com.neurosync.app.data.supabase;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import org.junit.Test;

public class RomRpcPayloadTest {

    @Test
    public void cameraRpcUsesIdempotentNumericPayloadWithoutPatientOrImage() {
        SupabaseModels.CameraSessionRpcPayload payload =
                new SupabaseModels.CameraSessionRpcPayload();
        payload.clientRequestId = "request-123";
        payload.exerciseId = "ex_shoulder_reach";
        payload.side = "left";
        payload.bestAngleDeg = 78f;

        JsonObject request = JsonParser.parseString(new Gson().toJson(
                new SupabaseModels.CameraSessionRpcRequest(payload)))
                .getAsJsonObject();
        JsonObject rpcPayload = request.getAsJsonObject("p_payload");

        assertEquals("request-123",
                rpcPayload.get("client_request_id").getAsString());
        assertEquals("ex_shoulder_reach",
                rpcPayload.get("exercise_id").getAsString());
        assertEquals(78f, rpcPayload.get("best_angle_deg").getAsFloat(), 0.01f);
        assertFalse(rpcPayload.has("patient_id"));
        assertFalse(rpcPayload.has("photo"));
        assertTrue(request.has("p_payload"));
    }

    @Test
    public void photoRpcContainsOnlyMeasurementValuesAndRequestId() {
        SupabaseModels.PhotoMeasurementRpcPayload payload =
                new SupabaseModels.PhotoMeasurementRpcPayload();
        payload.clientRequestId = "photo-request-456";
        payload.exerciseId = "ex_shoulder_reach";
        payload.joint = "shoulder_flexion";
        payload.side = "right";
        payload.bestAngleDeg = 72f;
        payload.confidence = 0.9f;

        JsonObject request = JsonParser.parseString(new Gson().toJson(
                new SupabaseModels.PhotoMeasurementRpcRequest(payload)))
                .getAsJsonObject();
        JsonObject rpcPayload = request.getAsJsonObject("p_payload");

        assertEquals("photo-request-456",
                rpcPayload.get("client_request_id").getAsString());
        assertEquals(72f, rpcPayload.get("best_angle_deg").getAsFloat(), 0.01f);
        assertFalse(rpcPayload.has("patient_id"));
        assertFalse(rpcPayload.has("photo"));
    }
}
