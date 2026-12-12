import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: userData, error: userError } =
    await authClient.auth.getUser();
  if (userError || !userData.user) {
    return jsonResponse({ error: "Authentication required" }, 401);
  }

  const uid = userData.user.id;
  const admin = createClient(supabaseUrl, serviceRoleKey);
  const tableNames = [
    "daily_logs",
    "exercise_sessions",
    "clinical_assessments",
    "recovery_index",
    "recovery_index_history",
    "alerts",
    "posture_sessions",
    "doctor_reports",
    "rehab_plans",
    "therapist_notes",
    "care_team",
    "invite_codes",
    "export_audit_log",
  ];
  const tableColumns: Record<string, string> = {
    daily_logs: "patient_id",
    exercise_sessions: "patient_id",
    clinical_assessments: "patient_id",
    recovery_index: "patient_id",
    recovery_index_history: "patient_id",
    alerts: "patient_id",
    posture_sessions: "patient_id",
    doctor_reports: "patient_id",
    rehab_plans: "patient_id",
    therapist_notes: "patient_id",
    care_team: "patient_id",
    invite_codes: "patient_id",
    export_audit_log: "user_id",
  };
  const exportData: Record<string, unknown> = {
    exported_at: new Date().toISOString(),
  };

  const { data: profile } = await admin
    .from("profiles")
    .select("*")
    .eq("id", uid)
    .maybeSingle();
  const { data: consent } = await admin
    .from("consents")
    .select("*")
    .eq("user_id", uid)
    .maybeSingle();
  const { data: patientProfile } = await admin
    .from("patient_profiles")
    .select("*")
    .eq("user_id", uid)
    .maybeSingle();
  exportData.profile = profile;
  exportData.consent = consent;
  exportData.patient_profile = patientProfile;

  for (const tableName of tableNames) {
    const column = tableColumns[tableName];
    const { data, error } = await admin
      .from(tableName)
      .select("*")
      .eq(column, uid);
    if (error) {
      return jsonResponse({ error: error.message }, 500);
    }
    exportData[tableName] = data ?? [];
  }

  const { data: auditStarted, error: auditError } = await admin
    .from("export_audit_log")
    .insert({
      user_id: uid,
      export_type: "json",
      status: "started",
    })
    .select("id")
    .single();
  if (auditError || !auditStarted) {
    return jsonResponse({ error: "Could not start export audit" }, 500);
  }

  const fileName = `neurosync-export-${Date.now()}.json`;
  const storagePath = `${uid}/${fileName}`;
  const bytes = new TextEncoder().encode(JSON.stringify(exportData, null, 2));
  const { error: uploadError } = await admin.storage
    .from("exports")
    .upload(storagePath, bytes, {
      contentType: "application/json",
      upsert: false,
    });
  if (uploadError) {
    await admin.from("export_audit_log").update({
      status: "failed",
      error_message: uploadError.message,
    }).eq("id", auditStarted.id);
    return jsonResponse({ error: uploadError.message }, 500);
  }

  const { data: signed, error: signedError } = await admin.storage
    .from("exports")
    .createSignedUrl(storagePath, 3600);
  if (signedError || !signed) {
    return jsonResponse({ error: signedError?.message ?? "Signed URL failed" }, 500);
  }

  await admin.from("export_audit_log").update({
    status: "completed",
    file_path: storagePath,
    size_bytes: bytes.byteLength,
  }).eq("id", auditStarted.id);

  return jsonResponse({
    signed_url: signed.signedUrl,
    file_name: fileName,
  });
});
