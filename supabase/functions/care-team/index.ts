import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (byte) => chars[byte % chars.length]).join("");
}

function authHeader(req: Request): string {
  return req.headers.get("Authorization") ?? "";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader(req) } },
  });
  const admin = createClient(supabaseUrl, serviceRoleKey);
  const { data: userData, error: userError } =
    await authClient.auth.getUser();
  if (userError || !userData.user) {
    return jsonResponse({ error: "Authentication required" }, 401);
  }

  const uid = userData.user.id;
  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }
  const action = String(payload.action ?? "");

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("role,full_name")
    .eq("id", uid)
    .single();
  if (profileError || !profile) {
    return jsonResponse({ error: "Profile not found" }, 404);
  }

  if (action === "generate_invite") {
    if (profile.role !== "patient") {
      return jsonResponse({ error: "Only patients can generate invites" }, 403);
    }
    const { data: consent } = await admin
      .from("consents")
      .select("sharing_with_care_team")
      .eq("user_id", uid)
      .single();
    if (!consent?.sharing_with_care_team) {
      return jsonResponse(
        { error: "Enable care-team sharing before generating an invite" },
        403,
      );
    }

    const expiresAt = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000,
    ).toISOString();
    let code = "";
    for (let attempt = 0; attempt < 10; attempt++) {
      code = randomCode();
      const { error } = await admin.from("invite_codes").insert({
        code,
        patient_id: uid,
        expires_at: expiresAt,
        revoked: false,
      });
      if (!error) break;
      if (attempt === 9) {
        return jsonResponse({ error: "Could not create a unique invite" }, 500);
      }
    }
    return jsonResponse({ code, expires_at: expiresAt });
  }

  if (action === "revoke_invite") {
    if (profile.role !== "patient") {
      return jsonResponse({ error: "Only patients can revoke invites" }, 403);
    }
    const { error } = await admin
      .from("invite_codes")
      .update({ revoked: true })
      .eq("patient_id", uid)
      .eq("revoked", false);
    if (error) {
      return jsonResponse({ error: error.message }, 500);
    }
    return jsonResponse({ revoked: true });
  }

  if (action === "link_invite") {
    if (!["therapist", "caregiver"].includes(profile.role)) {
      return jsonResponse(
        { error: "Only therapists or caregivers can link" },
        403,
      );
    }
    const code = String(payload.code ?? "").trim().toUpperCase();
    if (code.length !== 6) {
      return jsonResponse({ error: "Invite code must be 6 characters" }, 400);
    }
    const { data: invite, error: inviteError } = await admin
      .from("invite_codes")
      .select("patient_id,expires_at,revoked")
      .eq("code", code)
      .single();
    if (inviteError || !invite || invite.revoked) {
      return jsonResponse({ error: "Invalid invite code" }, 404);
    }
    if (new Date(invite.expires_at).getTime() <= Date.now()) {
      return jsonResponse({ error: "Invite code has expired" }, 410);
    }
    if (invite.patient_id === uid) {
      return jsonResponse({ error: "Cannot link to your own profile" }, 400);
    }

    const { data: patientConsent } = await admin
      .from("consents")
      .select("sharing_with_care_team")
      .eq("user_id", invite.patient_id)
      .single();
    if (!patientConsent?.sharing_with_care_team) {
      return jsonResponse(
        { error: "Patient has disabled care-team sharing" },
        403,
      );
    }

    const { error: linkError } = await admin.from("care_team").upsert({
      patient_id: invite.patient_id,
      member_id: uid,
      role: profile.role,
      linked_at: new Date().toISOString(),
    });
    if (linkError) {
      return jsonResponse({ error: linkError.message }, 500);
    }
    const { data: patientProfile } = await admin
      .from("profiles")
      .select("full_name")
      .eq("id", invite.patient_id)
      .single();
    return jsonResponse({
      patient_id: invite.patient_id,
      patient_name: patientProfile?.full_name ?? "Patient",
    });
  }

  if (action === "remove_member") {
    if (profile.role !== "patient") {
      return jsonResponse({ error: "Only patients can remove members" }, 403);
    }
    const memberId = String(payload.member_id ?? "");
    if (!memberId) {
      return jsonResponse({ error: "member_id is required" }, 400);
    }
    const { error } = await admin
      .from("care_team")
      .delete()
      .eq("patient_id", uid)
      .eq("member_id", memberId);
    if (error) {
      return jsonResponse({ error: error.message }, 500);
    }
    return jsonResponse({ removed: true });
  }

  return jsonResponse({ error: "Unknown action" }, 400);
});
