import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

type StorageBucket = {
  list(
    path: string,
    options: { limit: number },
  ): Promise<{
    data: Array<{ name: string; id: string | null }> | null;
    error: { message: string } | null;
  }>;
  remove(paths: string[]): Promise<{ error: { message: string } | null }>;
};

async function removeBucketFolder(
  storage: StorageBucket,
  prefix: string,
) {
  const { data, error } = await storage.list(prefix, { limit: 1000 });
  if (error) throw error;
  const files: string[] = [];
  for (const item of data ?? []) {
    const path = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.id === null) {
      await removeBucketFolder(storage, path);
    } else {
      files.push(path);
    }
  }
  if (files.length > 0) {
    const { error: removeError } = await storage.remove(files);
    if (removeError) throw removeError;
  }
}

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
  try {
    await removeBucketFolder(admin.storage.from("reports"), uid);
    await removeBucketFolder(admin.storage.from("exports"), uid);
  } catch (error) {
    return jsonResponse(
      { error: `Storage deletion failed: ${String(error)}` },
      500,
    );
  }

  const { error: deleteError } =
    await admin.auth.admin.deleteUser(uid);
  if (deleteError) {
    return jsonResponse({ error: deleteError.message }, 500);
  }
  return jsonResponse({ deleted: true });
});
