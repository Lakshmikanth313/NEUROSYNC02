package com.neurosync.app.data.supabase;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.neurosync.app.BuildConfig;

import okhttp3.OkHttpClient;
import retrofit2.Retrofit;
import retrofit2.converter.gson.GsonConverterFactory;

public final class SupabaseClientProvider {

    private static final Gson GSON = new GsonBuilder().create();
    private static Retrofit retrofit;
    private static SupabaseApi.AuthApi authApi;
    private static SupabaseApi.PostgrestApi postgrestApi;
    private static SupabaseApi.FunctionApi functionApi;
    private static SupabaseApi.StorageApi storageApi;
    private static OkHttpClient httpClient;

    private SupabaseClientProvider() {}

    public static String url() {
        return BuildConfig.SUPABASE_URL;
    }

    public static String anonKey() {
        return BuildConfig.SUPABASE_ANON_KEY;
    }

    public static Gson gson() {
        return GSON;
    }

    public static SupabaseApi.AuthApi authApi() {
        if (authApi == null) {
            authApi = retrofit().create(SupabaseApi.AuthApi.class);
        }
        return authApi;
    }

    public static SupabaseApi.PostgrestApi postgrestApi() {
        if (postgrestApi == null) {
            postgrestApi = retrofit().create(SupabaseApi.PostgrestApi.class);
        }
        return postgrestApi;
    }

    public static SupabaseApi.FunctionApi functionApi() {
        if (functionApi == null) {
            functionApi = retrofit().create(SupabaseApi.FunctionApi.class);
        }
        return functionApi;
    }

    public static SupabaseApi.StorageApi storageApi() {
        if (storageApi == null) {
            storageApi = retrofit().create(SupabaseApi.StorageApi.class);
        }
        return storageApi;
    }

    public static OkHttpClient httpClient() {
        if (httpClient == null) {
            httpClient = new OkHttpClient.Builder().build();
        }
        return httpClient;
    }

    private static synchronized Retrofit retrofit() {
        if (retrofit == null) {
            String baseUrl = url();
            if (!baseUrl.endsWith("/")) baseUrl += "/";
            OkHttpClient client = httpClient();
            retrofit = new Retrofit.Builder()
                    .baseUrl(baseUrl)
                    .client(client)
                    .addConverterFactory(GsonConverterFactory.create(GSON))
                    .build();
        }
        return retrofit;
    }
}
