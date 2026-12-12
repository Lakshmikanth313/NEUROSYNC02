package com.neurosync.app.data.supabase;

import static org.junit.Assert.assertTrue;

import okhttp3.MediaType;
import okhttp3.ResponseBody;
import org.junit.Test;

import retrofit2.Response;

public class SupabaseResponseErrorsTest {

    @Test
    public void from_identifiesRowLevelSecurityFailures() {
        Response<Void> response = Response.error(
                403,
                ResponseBody.create(
                        MediaType.parse("application/json"),
                        "{\"code\":\"42501\",\"message\":\"new row violates row-level security policy\"}"
                )
        );

        String message = SupabaseResponseErrors.from(response, "data save")
                .getMessage();

        assertTrue(message.contains("row-level security"));
        assertTrue(message.contains("Health Data Processing"));
        assertTrue(message.contains("42501"));
    }

    @Test
    public void fromIdentifiesMissingSupabaseTables() {
        Response<Void> response = Response.error(
                404,
                ResponseBody.create(
                        MediaType.parse("application/json"),
                        "{\"code\":\"PGRST205\",\"message\":\"Could not find table\"}"
                )
        );

        String message = SupabaseResponseErrors.from(response, "data save")
                .getMessage();

        assertTrue(message.contains("required Supabase table is missing"));
        assertTrue(message.contains("schema.sql"));
    }
}
