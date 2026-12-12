package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.AuthSession;
import com.neurosync.app.data.supabase.EncryptedSessionStore;
import com.neurosync.app.data.supabase.RealtimeChange;
import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseApi;
import com.neurosync.app.data.supabase.SupabaseAuthException;
import com.neurosync.app.data.supabase.SupabaseClientProvider;
import com.neurosync.app.data.supabase.SupabaseModels;
import com.neurosync.app.data.supabase.SupabaseResponseErrors;
import com.neurosync.app.data.supabase.SupabaseRealtimeClient;

import java.util.ArrayList;
import java.util.List;

import retrofit2.Call;
import retrofit2.Response;

public final class SupabaseCareTeamRepository implements CareTeamRepository {

    private final SupabaseApi.PostgrestApi postgrestApi;
    private final SupabaseApi.FunctionApi functionApi;
    private final EncryptedSessionStore sessionStore;

    SupabaseCareTeamRepository(SupabaseApi.PostgrestApi postgrestApi,
                               SupabaseApi.FunctionApi functionApi,
                               EncryptedSessionStore sessionStore) {
        this.postgrestApi = postgrestApi;
        this.functionApi = functionApi;
        this.sessionStore = sessionStore;
    }

    @Override
    public void getMembers(Callback<List<Member>> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before loading the care team.", 401));
            return;
        }
        postgrestApi.getCareTeamMembers(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "member_id,role,linked_at",
                        "eq." + session.userId,
                        "linked_at.asc"
                )
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.CareTeamMemberResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.CareTeamMemberResponse>> call,
                            Response<List<SupabaseModels.CareTeamMemberResponse>> response) {
                        if (!response.isSuccessful() || response.body() == null) {
                            callback.onError(apiError(response));
                            return;
                        }
                        loadMemberNames(
                                response.body(),
                                session.accessToken,
                                callback
                        );
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.CareTeamMemberResponse>> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void getLinkedPatients(Callback<List<LinkedPatient>> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before loading linked patients.", 401));
            return;
        }
        postgrestApi.getLinkedPatients(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "patient_id,role,linked_at",
                        "eq." + session.userId,
                        "linked_at.asc"
                )
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.CareTeamLinkedPatientResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.CareTeamLinkedPatientResponse>> call,
                            Response<List<SupabaseModels.CareTeamLinkedPatientResponse>> response) {
                        if (!response.isSuccessful() || response.body() == null) {
                            callback.onError(apiError(response));
                            return;
                        }
                        loadLinkedPatientNames(
                                response.body(),
                                session.accessToken,
                                callback
                        );
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.CareTeamLinkedPatientResponse>> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void getCurrentInvite(
            Callback<SupabaseModels.InviteCodeResponse> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before loading an invite code.", 401));
            return;
        }
        postgrestApi.getInviteCodes(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        "code,expires_at,revoked",
                        "eq." + session.userId,
                        "eq.false",
                        "expires_at.desc",
                        1
                )
                .enqueue(new retrofit2.Callback<
                        List<SupabaseModels.InviteCodeResponse>>() {
                    @Override
                    public void onResponse(
                            Call<List<SupabaseModels.InviteCodeResponse>> call,
                            Response<List<SupabaseModels.InviteCodeResponse>> response) {
                        if (response.isSuccessful() && response.body() != null) {
                            callback.onSuccess(response.body().isEmpty()
                                    ? null : response.body().get(0));
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<List<SupabaseModels.InviteCodeResponse>> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public void generateInvite(
            Callback<SupabaseModels.CareTeamFunctionResponse> callback) {
        callCareTeamFunction("generate_invite", null, null, callback);
    }

    @Override
    public void revokeInvite(
            Callback<SupabaseModels.CareTeamFunctionResponse> callback) {
        callCareTeamFunction("revoke_invite", null, null, callback);
    }

    @Override
    public void linkInvite(
            String code,
            Callback<SupabaseModels.CareTeamFunctionResponse> callback) {
        callCareTeamFunction("link_invite", code, null, callback);
    }

    @Override
    public void removeMember(String memberId, Callback<Void> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before removing a member.", 401));
            return;
        }
        functionApi.careTeam(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        new SupabaseModels.CareTeamFunctionRequest(
                                "remove_member", null, memberId)
                )
                .enqueue(new retrofit2.Callback<
                        SupabaseModels.CareTeamFunctionResponse>() {
                    @Override
                    public void onResponse(
                            Call<SupabaseModels.CareTeamFunctionResponse> call,
                            Response<SupabaseModels.CareTeamFunctionResponse> response) {
                        if (response.isSuccessful()) {
                            callback.onSuccess(null);
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<SupabaseModels.CareTeamFunctionResponse> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    @Override
    public RealtimeSubscription subscribeMembers(
            Callback<RealtimeChange> changeCallback,
            Callback<Exception> errorCallback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            errorCallback.onError(new SupabaseAuthException(
                    "Sign in again before subscribing to care team.", 401));
            return null;
        }
        return SupabaseRealtimeClient.subscribe(
                "care_team",
                "patient_id",
                session.userId,
                new RealtimeSubscription.Callback() {
                    @Override
                    public void onChange(RealtimeChange change) {
                        changeCallback.onSuccess(change);
                    }

                    @Override
                    public void onError(Exception error) {
                        errorCallback.onError(error);
                    }
                }
        );
    }

    @Override
    public RealtimeSubscription subscribeLinkedPatients(
            Callback<RealtimeChange> changeCallback,
            Callback<Exception> errorCallback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            errorCallback.onError(new SupabaseAuthException(
                    "Sign in again before subscribing to linked patients.", 401));
            return null;
        }
        return SupabaseRealtimeClient.subscribe(
                "care_team",
                "member_id",
                session.userId,
                new RealtimeSubscription.Callback() {
                    @Override
                    public void onChange(RealtimeChange change) {
                        changeCallback.onSuccess(change);
                    }

                    @Override
                    public void onError(Exception error) {
                        errorCallback.onError(error);
                    }
                }
        );
    }

    private void callCareTeamFunction(
            String action,
            String code,
            String memberId,
            Callback<SupabaseModels.CareTeamFunctionResponse> callback) {
        AuthSession session = sessionStore.load();
        if (session == null) {
            callback.onError(new SupabaseAuthException(
                    "Sign in again before using care-team functions.", 401));
            return;
        }
        functionApi.careTeam(
                        SupabaseClientProvider.anonKey(),
                        "Bearer " + session.accessToken,
                        new SupabaseModels.CareTeamFunctionRequest(
                                action, code, memberId)
                )
                .enqueue(new retrofit2.Callback<
                        SupabaseModels.CareTeamFunctionResponse>() {
                    @Override
                    public void onResponse(
                            Call<SupabaseModels.CareTeamFunctionResponse> call,
                            Response<SupabaseModels.CareTeamFunctionResponse> response) {
                        if (response.isSuccessful() && response.body() != null) {
                            callback.onSuccess(response.body());
                        } else {
                            callback.onError(apiError(response));
                        }
                    }

                    @Override
                    public void onFailure(
                            Call<SupabaseModels.CareTeamFunctionResponse> call,
                            Throwable throwable) {
                        callback.onError(networkError(throwable));
                    }
                });
    }

    private void loadMemberNames(
            List<SupabaseModels.CareTeamMemberResponse> rows,
            String accessToken,
            Callback<List<Member>> callback) {
        List<Member> members = new ArrayList<>();
        if (rows.isEmpty()) {
            callback.onSuccess(members);
            return;
        }
        for (SupabaseModels.CareTeamMemberResponse row : rows) {
            postgrestApi.getProfile(
                            SupabaseClientProvider.anonKey(),
                            "Bearer " + accessToken,
                            "id,full_name",
                            "eq." + row.memberId
                    )
                    .enqueue(new retrofit2.Callback<
                            List<SupabaseModels.ProfileResponse>>() {
                        @Override
                        public void onResponse(
                                Call<List<SupabaseModels.ProfileResponse>> call,
                                Response<List<SupabaseModels.ProfileResponse>> response) {
                            String name = "Care-team member";
                            if (response.isSuccessful()
                                    && response.body() != null
                                    && !response.body().isEmpty()
                                    && response.body().get(0).fullName != null) {
                                name = response.body().get(0).fullName;
                            }
                            members.add(new Member(
                                    row.memberId,
                                    name,
                                    row.role,
                                    row.linkedAt
                            ));
                            if (members.size() == rows.size()) {
                                callback.onSuccess(members);
                            }
                        }

                        @Override
                        public void onFailure(
                                Call<List<SupabaseModels.ProfileResponse>> call,
                                Throwable throwable) {
                            callback.onError(networkError(throwable));
                        }
                    });
        }
    }

    private void loadLinkedPatientNames(
            List<SupabaseModels.CareTeamLinkedPatientResponse> rows,
            String accessToken,
            Callback<List<LinkedPatient>> callback) {
        List<LinkedPatient> patients = new ArrayList<>();
        if (rows.isEmpty()) {
            callback.onSuccess(patients);
            return;
        }
        for (SupabaseModels.CareTeamLinkedPatientResponse row : rows) {
            postgrestApi.getProfile(
                            SupabaseClientProvider.anonKey(),
                            "Bearer " + accessToken,
                            "id,full_name",
                            "eq." + row.patientId
                    )
                    .enqueue(new retrofit2.Callback<
                            List<SupabaseModels.ProfileResponse>>() {
                        @Override
                        public void onResponse(
                                Call<List<SupabaseModels.ProfileResponse>> call,
                                Response<List<SupabaseModels.ProfileResponse>> response) {
                            String name = "Patient";
                            if (response.isSuccessful()
                                    && response.body() != null
                                    && !response.body().isEmpty()
                                    && response.body().get(0).fullName != null) {
                                name = response.body().get(0).fullName;
                            }
                            patients.add(new LinkedPatient(
                                    row.patientId,
                                    name,
                                    row.role,
                                    row.linkedAt
                            ));
                            if (patients.size() == rows.size()) {
                                callback.onSuccess(patients);
                            }
                        }

                        @Override
                        public void onFailure(
                                Call<List<SupabaseModels.ProfileResponse>> call,
                                Throwable throwable) {
                            callback.onError(networkError(throwable));
                        }
                    });
        }
    }

    private Exception apiError(Response<?> response) {
        return SupabaseResponseErrors.from(response, "care-team request");
    }

    private Exception networkError(Throwable throwable) {
        return new SupabaseAuthException(
                "Could not reach Supabase. Check your network connection.",
                0,
                throwable
        );
    }
}
