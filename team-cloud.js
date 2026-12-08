import { supabase, currentUser } from "./supabase-cloud.js";

async function requireClient() {
  if (!supabase) throw new Error("Supabase 云端项目尚未配置。");
  const user = await currentUser();
  if (!user) throw new Error("请先登录 POINTS 账号。");
  return { db: supabase, user };
}

export async function listMyTeams() {
  const { db, user } = await requireClient();
  const { data, error } = await db.from("teams")
    .select("id,name,invite_code,owner_id,created_at,team_members!inner(role,joined_at)")
    .eq("team_members.user_id", user.id)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data || []).map(team => ({
    id: team.id,
    name: team.name,
    inviteCode: team.invite_code,
    ownerId: team.owner_id,
    createdAt: team.created_at,
    role: team.team_members?.[0]?.role || "member",
    joinedAt: team.team_members?.[0]?.joined_at || null
  }));
}

export async function createTeam(name) {
  const { db } = await requireClient();
  const { data, error } = await db.rpc("create_team", { p_name: String(name || "").trim() });
  if (error) throw error;
  return data;
}

export async function joinTeam(inviteCode) {
  const { db } = await requireClient();
  const { data, error } = await db.rpc("join_team", {
    p_invite_code: String(inviteCode || "").trim().toUpperCase()
  });
  if (error) throw error;
  return data;
}

export async function getTeamMembers(teamId) {
  const { db } = await requireClient();
  const { data, error } = await db.rpc("get_team_members", { p_team_id: teamId });
  if (error) throw error;
  return data || [];
}

export async function loadTeamState(teamId) {
  const { db } = await requireClient();
  const { data, error } = await db.from("team_state")
    .select("state,updated_at,updated_by")
    .eq("team_id", teamId)
    .single();
  if (error) throw error;
  return data;
}

export async function saveTeamState(teamId, state) {
  const { db, user } = await requireClient();
  const { error } = await db.from("team_state").upsert({
    team_id: teamId,
    state,
    updated_at: new Date().toISOString(),
    updated_by: user.id
  }, { onConflict: "team_id" });
  if (error) throw error;
}

export async function leaveTeam(teamId) {
  const { db } = await requireClient();
  const { data, error } = await db.rpc("leave_team", { p_team_id: teamId });
  if (error) throw error;
  return data;
}

export async function dissolveTeam(teamId) {
  const { db } = await requireClient();
  const { data, error } = await db.rpc("dissolve_team", { p_team_id: teamId });
  if (error) throw error;
  return data;
}

export async function watchTeamState(teamId, callback) {
  const { db } = await requireClient();
  const channel = db.channel("points-team-" + teamId)
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "team_state",
      filter: "team_id=eq." + teamId
    }, callback)
    .subscribe();
  return () => db.removeChannel(channel);
}
