package com.neurosync.app.data.repository;

import com.neurosync.app.data.supabase.RealtimeSubscription;
import com.neurosync.app.data.supabase.SupabaseModels;

import java.util.List;

public interface CareTeamRepository {

    interface Callback<T> {
        void onSuccess(T result);
        void onError(Exception error);
    }

    final class Member {
        public final String memberId;
        public final String name;
        public final String role;
        public final String linkedAt;

        public Member(String memberId, String name, String role,
                      String linkedAt) {
            this.memberId = memberId;
            this.name = name;
            this.role = role;
            this.linkedAt = linkedAt;
        }
    }

    final class LinkedPatient {
        public final String patientId;
        public final String name;
        public final String role;
        public final String linkedAt;

        public LinkedPatient(String patientId, String name, String role,
                             String linkedAt) {
            this.patientId = patientId;
            this.name = name;
            this.role = role;
            this.linkedAt = linkedAt;
        }
    }

    void getMembers(Callback<List<Member>> callback);

    void getLinkedPatients(Callback<List<LinkedPatient>> callback);

    void getCurrentInvite(Callback<SupabaseModels.InviteCodeResponse> callback);

    void generateInvite(Callback<SupabaseModels.CareTeamFunctionResponse> callback);

    void revokeInvite(Callback<SupabaseModels.CareTeamFunctionResponse> callback);

    void linkInvite(String code,
                    Callback<SupabaseModels.CareTeamFunctionResponse> callback);

    void removeMember(String memberId, Callback<Void> callback);

    RealtimeSubscription subscribeMembers(
            Callback<com.neurosync.app.data.supabase.RealtimeChange> changeCallback,
            Callback<Exception> errorCallback);

    RealtimeSubscription subscribeLinkedPatients(
            Callback<com.neurosync.app.data.supabase.RealtimeChange> changeCallback,
            Callback<Exception> errorCallback);
}
