import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase, useSupabaseAuth } from "../../../hooks/useSupabaseAuth";
import { Conversation } from "../../../types/database.types";
import EncryptedChat from "../../components/ui/EncryptedChat";
import {
  MessageSquare,
  Search,
  Lock,
  UserCheck,
  FolderLock,
  ArrowLeft,
  RefreshCw,
  ArchiveRestore,
  Users,
  Shield,
  UserX,
  User,
  Mail,
  PlusCircle,
} from "lucide-react";
import { toast } from "sonner";

interface ProfileItem {
  id: string;
  email?: string;
  full_name?: string;
  avatar_url?: string;
  role?: string;
  created_at?: string;
}

interface TeamMember {
  user_id: string;
  role: string;
  email?: string;
  full_name: string;
  avatar_url?: string;
}

export default function AdminMessages() {
  const { user, userRole } = useSupabaseAuth();
  const isSuperAdmin = userRole === "superadmin";
  const isDirection = userRole === "admin" || userRole === "superadmin";
  const canAssign = userRole === "admin" || userRole === "superadmin";

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [profilesMap, setProfilesMap] = useState<Record<string, ProfileItem>>({});
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [selectedConversation, setSelectedConversation] =
    useState<Conversation | null>(null);

  // Filtres
  const [filterStatus, setFilterStatus] = useState<
    "active" | "open" | "closed" | "archived" | "all"
  >("active");
  const [selectedAgentFilter, setSelectedAgentFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);

  // 1. Récupération des membres de l'équipe (Admin, SuperAdmin et Agent)
  const fetchTeamMembers = useCallback(async () => {
    if (!supabase) return;
    try {
      const { data: roles, error: rolesErr } = await supabase
        .from("user_roles")
        .select("user_id, role")
        .in("role", ["admin", "superadmin", "agent"]);

      if (rolesErr) throw rolesErr;

      const staffIds = (roles || []).map((r) => r.user_id);
      if (staffIds.length === 0) {
        setTeamMembers([]);
        return;
      }

      const { data: profs, error: profErr } = await supabase
        .from("profiles")
        .select("id, email, full_name, avatar_url")
        .in("id", staffIds);

      let fallbackProfs = profs;
      if (profErr) {
        const { data: fallback } = await supabase
          .from("profiles")
          .select("id, email, full_name")
          .in("id", staffIds);
        fallbackProfs = fallback;
      }

      const members: TeamMember[] = (roles || []).map((r) => {
        const p = (fallbackProfs || []).find((prof) => prof.id === r.user_id);
        
        let displayName = p?.full_name?.trim();
        if (!displayName && p?.email) {
          const prefix = p.email.split("@")[0];
          displayName = prefix.charAt(0).toUpperCase() + prefix.slice(1);
        }

        const roleLabel =
          r.role === "superadmin"
            ? "Super Administrateur"
            : r.role === "admin"
            ? "Administrateur"
            : "Agent MSF";

        return {
          user_id: r.user_id,
          role: r.role,
          email: p?.email || "Email non renseigné",
          full_name: displayName || roleLabel,
          avatar_url: p?.avatar_url,
        };
      });

      setTeamMembers(members);
    } catch (err) {
      console.error("Erreur de chargement de l'équipe :", err);
    }
  }, []);

  // 2. Récupération des conversations et des nouveaux utilisateurs
  const fetchConversationsData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    try {
      let query = supabase
        .from("conversations")
        .select("*")
        .order("updated_at", { ascending: false });

      // Si l'utilisateur est agent, on restreint strictement à ses dossiers
      if (userRole === "agent" && user?.id) {
        query = query.eq("agent_id", user.id);
      }

      const { data: convs, error: convErr } = await query;
      if (convErr) throw convErr;

      let convList: Conversation[] = convs || [];

      // Si l'utilisateur est admin/superadmin, on affiche aussi les nouveaux inscrits n'ayant pas encore de conversation
      if (isDirection) {
        const { data: roles } = await supabase
          .from("user_roles")
          .select("user_id")
          .in("role", ["admin", "superadmin", "agent"]);
          
        const staffIds = new Set((roles || []).map((r) => r.user_id));

        const { data: allProfs } = await supabase
          .from("profiles")
          .select("id, email, full_name, avatar_url, created_at")
          .order("created_at", { ascending: false });

        if (allProfs) {
          const clientsWithConv = new Set(convList.map((c) => c.client_id));
          const newClients = allProfs.filter(
            (p) => !staffIds.has(p.id) && !clientsWithConv.has(p.id)
          );

          // On crée des "fausses" conversations pour permettre la prise de contact
          const newUsersConvs: Conversation[] = newClients.map((nc) => ({
            id: `new_${nc.id}`,
            client_id: nc.id,
            agent_id: null,
            subject: "Nouvel utilisateur (Sans conversation)",
            status: "open",
            created_at: nc.created_at || new Date().toISOString(),
            updated_at: nc.created_at || new Date().toISOString(),
          }));

          convList = [...newUsersConvs, ...convList];

          // Ajout au dictionnaire des profils
          const map: Record<string, ProfileItem> = {};
          newClients.forEach((nc) => {
            map[nc.id] = nc;
          });
          setProfilesMap((prev) => ({ ...prev, ...map }));
        }
      }

      setConversations(convList);

      const allUserIds = Array.from(
        new Set([
          ...convList.map((c) => c.client_id),
          ...convList.map((c) => c.agent_id).filter(Boolean),
        ])
      ) as string[];

      if (allUserIds.length > 0) {
        const { data: profs, error: profErr } = await supabase
          .from("profiles")
          .select("id, email, full_name, avatar_url")
          .in("id", allUserIds);

        const activeProfs = profErr
          ? (
              await supabase
                .from("profiles")
                .select("id, email, full_name")
                .in("id", allUserIds)
            ).data
          : profs;

        if (activeProfs) {
          const map: Record<string, ProfileItem> = {};
          activeProfs.forEach((p) => {
            map[p.id] = p;
          });
          setProfilesMap((prev) => ({ ...prev, ...map }));
        }
      }
    } catch (err: unknown) {
      console.error("Erreur chargement des conversations admin :", err);
      toast.error("Impossible de charger les conversations.");
    } finally {
      setLoading(false);
    }
  }, [userRole, user?.id, isDirection]);

  useEffect(() => {
    fetchTeamMembers();
    fetchConversationsData();
  }, [fetchTeamMembers, fetchConversationsData]);

  // Écoute Realtime sur les conversations
  useEffect(() => {
    if (!supabase) return;
    let channel = supabase.channel("admin-conversations-realtime");
    
    if (userRole === "agent" && user?.id) {
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversations", filter: `agent_id=eq.${user.id}` },
        () => fetchConversationsData()
      );
    } else {
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversations" },
        () => fetchConversationsData()
      );
    }

    channel.subscribe();
    return () => {
      if (supabase) supabase.removeChannel(channel);
    };
  }, [fetchConversationsData, userRole, user?.id]);

  // Sélections avec création à la volée pour les nouveaux clients
  const handleSelectConversation = async (conv: Conversation) => {
    if (conv.id.startsWith("new_")) {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from("conversations")
          .insert({
            client_id: conv.client_id,
            agent_id: null,
            subject: "Prise de contact",
            status: "open",
          })
          .select()
          .single();

        if (error) throw error;
        if (data) {
          setSelectedConversation(data);
          toast.success("Espace de messagerie créé pour ce nouveau client.");
          await fetchConversationsData();
        }
      } catch (err) {
        toast.error("Erreur lors de l'initialisation de la conversation.");
        console.error(err);
      } finally {
        setLoading(false);
      }
    } else {
      setSelectedConversation(conv);
    }
  };

  // Actions d'attribution de dossier (Mise à jour conversation + demandes devis)
  const handleAssignAgent = async (
    convId: string,
    targetAgentId: string | null,
  ) => {
    if (!supabase) return;
    try {
      const { error } = await supabase
        .from("conversations")
        .update({
          agent_id: targetAgentId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", convId);

      if (error) throw error;

      // Synchronisation sur la table devis_requests si applicable
      const conv = conversations.find((c) => c.id === convId);
      if (conv) {
        await supabase
          .from("devis_requests")
          .update({ assigned_to: targetAgentId })
          .eq("client_id", conv.client_id);
      }

      if (!targetAgentId) {
        toast.info("Dossier remis dans la file d'attente (non assigné).");
      } else if (targetAgentId === user?.id) {
        toast.success("Dossier assigné à vous avec succès !");
      } else {
        const assignedMember = teamMembers.find((m) => m.user_id === targetAgentId);
        const name = assignedMember?.full_name || "le conseiller/agent";
        toast.success(`Dossier transféré à ${name} avec succès !`);
      }

      await fetchConversationsData();
      
      if (selectedConversation?.id === convId) {
        setSelectedConversation((prev) => prev ? { ...prev, agent_id: targetAgentId } : null);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erreur d'attribution.";
      toast.error(msg);
    }
  };

  // Changement de statut (Ouvert, Clôturé, Archivé)
  const handleStatusChange = async (
    convId: string,
    newStatus: "open" | "closed" | "archived",
  ) => {
    if (!supabase) return;
    try {
      const { error } = await supabase
        .from("conversations")
        .update({
          status: newStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("id", convId);

      if (error) throw error;

      if (newStatus === "archived") toast.success("Dossier archivé.");
      else if (newStatus === "closed") toast.success("Conversation clôturée.");
      else toast.success("Conversation rouverte.");

      await fetchConversationsData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erreur de mise à jour.");
    }
  };

  // Calcul du résumé de charge par membre de l'équipe (Visible Direction)
  const teamWorkload = useMemo(() => {
    const stats: Record<
      string,
      { total: number; open: number; archived: number; name: string; role: string }
    > = {};

    teamMembers.forEach((m) => {
      stats[m.user_id] = {
        total: 0,
        open: 0,
        archived: 0,
        name: m.full_name,
        role: m.role,
      };
    });

    stats["unassigned"] = {
      total: 0,
      open: 0,
      archived: 0,
      name: "Non assignés",
      role: "none",
    };

    conversations.forEach((c) => {
      if (c.id.startsWith("new_")) return; // Exclure les nouveaux clients purs des stats
      const key = c.agent_id && stats[c.agent_id] ? c.agent_id : "unassigned";
      if (!stats[key]) {
        stats[key] = { total: 0, open: 0, archived: 0, name: "Autre", role: "none" };
      }
      stats[key].total += 1;
      if (c.status === "open") stats[key].open += 1;
      if (c.status === "archived") stats[key].archived += 1;
    });

    return stats;
  }, [teamMembers, conversations]);

  // Obtenir le nom complet d'un client
  const getClientInfo = (clientId: string) => {
    const prof = profilesMap[clientId];
    let name = prof?.full_name?.trim();
    if (!name && prof?.email) {
      const prefix = prof.email.split("@")[0];
      name = prefix.charAt(0).toUpperCase() + prefix.slice(1);
    }
    return {
      fullName: name || "Client MSF",
      email: prof?.email || null,
      avatarUrl: prof?.avatar_url || null,
      initial: (name || "C").charAt(0).toUpperCase(),
    };
  };

  // Filtrage combiné (Recherche, Statut, Filtre SuperAdmin / Agent)
  const filteredConversations = useMemo(() => {
    return conversations.filter((conv) => {
      if (filterStatus === "active") {
        if (conv.status === "archived") return false;
      } else if (filterStatus === "open") {
        if (conv.status !== "open") return false;
      } else if (filterStatus === "closed") {
        if (conv.status !== "closed") return false;
      } else if (filterStatus === "archived") {
        if (conv.status !== "archived") return false;
      }

      if (selectedAgentFilter === "me") {
        if (conv.agent_id !== user?.id) return false;
      } else if (selectedAgentFilter === "unassigned") {
        if (conv.agent_id) return false;
      } else if (selectedAgentFilter !== "all") {
        if (conv.agent_id !== selectedAgentFilter) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const clientInfo = getClientInfo(conv.client_id);
        const assignedMember = conv.agent_id
          ? teamMembers.find((m) => m.user_id === conv.agent_id)
          : null;
        const assignedAgentProfile = conv.agent_id ? profilesMap[conv.agent_id] : null;

        const clientName = clientInfo.fullName.toLowerCase();
        const clientEmail = (clientInfo.email || "").toLowerCase();
        const agentName = (
          assignedMember?.full_name ||
          assignedAgentProfile?.full_name ||
          ""
        ).toLowerCase();
        const subject = conv.subject.toLowerCase();

        return (
          clientName.includes(q) ||
          clientEmail.includes(q) ||
          agentName.includes(q) ||
          subject.includes(q)
        );
      }

      return true;
    });
  }, [
    conversations,
    profilesMap,
    teamMembers,
    filterStatus,
    selectedAgentFilter,
    searchQuery,
    user?.id,
  ]);

  const formatDate = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
  };

  const getAgentName = (agentId?: string | null) => {
    if (!agentId) return null;
    const fromTeam = teamMembers.find((m) => m.user_id === agentId);
    if (fromTeam?.full_name) return fromTeam.full_name;
    const fromMap = profilesMap[agentId];
    if (fromMap?.full_name) return fromMap.full_name;
    if (fromMap?.email) {
      const prefix = fromMap.email.split("@")[0];
      return prefix.charAt(0).toUpperCase() + prefix.slice(1);
    }
    return "Conseiller MSF";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0a0f1e] flex items-center gap-3">
            <span>Messagerie & Suivi des Dossiers</span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 text-emerald-800 text-xs font-semibold rounded-full border border-emerald-300">
              <Lock className="w-3.5 h-3.5" />
              AES-256 Actif
            </span>
          </h1>
          <p className="text-gray-600 text-sm mt-1">
            Gestion des communications clients, transferts aux agents et chiffrement de bout en bout.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              fetchTeamMembers();
              fetchConversationsData();
            }}
            className="px-3.5 py-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-semibold rounded-xl transition-colors flex items-center gap-2 shadow-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Actualiser</span>
          </button>

          <span className="px-3.5 py-2 bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold rounded-xl flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            {conversations.filter((c) => c.status === "open").length} dossiers
            actifs
          </span>
        </div>
      </div>

      {isDirection && (
        <div className="bg-gradient-to-r from-slate-900 via-[#0a0f1e] to-slate-900 text-white rounded-2xl p-5 shadow-lg border border-[#d4af37]/30">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-gray-800">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-[#d4af37]/20 border border-[#d4af37]/40 rounded-xl text-[#d4af37]">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <span>Vue de Direction</span>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 bg-[#d4af37] text-[#0a0f1e] rounded">
                    {userRole}
                  </span>
                </h2>
                <p className="text-xs text-gray-400">
                  Visualisez, qualifiez les nouveaux arrivants et transférez les dossiers aux agents de l'équipe.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-300 font-medium flex items-center gap-1">
                <Users className="w-4 h-4 text-[#d4af37]" />
                Filtrer par rôle :
              </span>
              <select
                value={selectedAgentFilter}
                onChange={(e) => setSelectedAgentFilter(e.target.value)}
                className="bg-gray-800 text-white text-xs border border-gray-700 rounded-xl px-3 py-2 focus:outline-none focus:border-[#d4af37] cursor-pointer"
              >
                <option value="all">Tous les dossiers ({conversations.length})</option>
                <option value="me">Mes dossiers assignés ({teamWorkload[user?.id || ""]?.total || 0})</option>
                <option value="unassigned">Nouveaux / Non assignés ({teamWorkload["unassigned"]?.total || 0})</option>
                <optgroup label="L'Équipe MSF">
                  {teamMembers.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.full_name} ({m.role === "superadmin" ? "S.Admin" : m.role === "admin" ? "Admin" : "Agent"}) — {teamWorkload[m.user_id]?.open || 0}/{teamWorkload[m.user_id]?.total || 0}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-4">
            <button
              onClick={() => setSelectedAgentFilter("unassigned")}
              className={`p-2.5 rounded-xl border text-left transition-all ${
                selectedAgentFilter === "unassigned"
                  ? "bg-amber-500/20 border-amber-400"
                  : "bg-gray-800/60 border-gray-700 hover:bg-gray-800"
              }`}
            >
              <div className="text-[10px] text-amber-400 font-bold uppercase">Non assignés</div>
              <div className="text-lg font-bold text-white mt-0.5">
                {teamWorkload["unassigned"]?.total || 0}
              </div>
              <div className="text-[10px] text-gray-400">
                {teamWorkload["unassigned"]?.open || 0} en attente
              </div>
            </button>

            {teamMembers.map((m) => {
              const stat = teamWorkload[m.user_id] || { total: 0, open: 0, archived: 0 };
              const isSelected = selectedAgentFilter === m.user_id;
              return (
                <button
                  key={m.user_id}
                  onClick={() => setSelectedAgentFilter(isSelected ? "all" : m.user_id)}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    isSelected
                      ? "bg-[#d4af37]/20 border-[#d4af37]"
                      : "bg-gray-800/60 border-gray-700 hover:bg-gray-800"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] text-gray-300 font-bold truncate max-w-[90px]" title={m.full_name}>
                      {m.full_name}
                    </span>
                    <span
                      className={`text-[8px] font-bold px-1 rounded uppercase ${
                        m.role === "superadmin"
                          ? "bg-[#d4af37] text-black"
                          : m.role === "admin"
                          ? "bg-blue-900/60 text-blue-200"
                          : "bg-emerald-900/60 text-emerald-200"
                      }`}
                    >
                      {m.role === "superadmin" ? "S.Admin" : m.role === "admin" ? "Admin" : "Agent"}
                    </span>
                  </div>
                  <div className="text-lg font-bold text-white mt-0.5">
                    {stat.open}{" "}
                    <span className="text-xs text-gray-400 font-normal">
                      / {stat.total}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#d4af37]">
                    {stat.open} ouverts • {stat.archived} archivés
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[650px]">
        <div
          className={`lg:col-span-4 bg-white rounded-2xl border border-gray-200 shadow-sm p-4 flex flex-col ${
            selectedConversation ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="relative mb-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Rechercher par client, conseiller, sujet..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs text-gray-900 placeholder:text-gray-400 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-[#d4af37]"
            />
          </div>

          <div className="flex items-center gap-1.5 pb-3 mb-2 border-b border-gray-100 overflow-x-auto">
            <button
              onClick={() => setFilterStatus("active")}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                filterStatus === "active"
                  ? "bg-[#0a0f1e] text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              Actifs ({conversations.filter((c) => c.status !== "archived").length})
            </button>
            <button
              onClick={() => setFilterStatus("open")}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                filterStatus === "open"
                  ? "bg-emerald-600 text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              Ouverts ({conversations.filter((c) => c.status === "open").length})
            </button>
            <button
              onClick={() => setFilterStatus("closed")}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                filterStatus === "closed"
                  ? "bg-gray-700 text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              Clôturés ({conversations.filter((c) => c.status === "closed").length})
            </button>
            <button
              onClick={() => setFilterStatus("archived")}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                filterStatus === "archived"
                  ? "bg-purple-700 text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              Archivés ({conversations.filter((c) => c.status === "archived").length})
            </button>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-gray-400">
                <div className="w-6 h-6 border-2 border-[#d4af37] border-t-transparent rounded-full animate-spin" />
                <span className="text-xs">Chargement des flux sécurisés...</span>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="py-12 text-center px-4">
                <FolderLock className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-gray-700">Aucun dossier trouvé</p>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const clientInfo = getClientInfo(conv.client_id);
                const isSelected = selectedConversation?.id === conv.id;
                const isAssignedToMe = conv.agent_id === user?.id;
                const assignedAgentName = getAgentName(conv.agent_id);
                const isNewUser = conv.id.startsWith("new_");

                return (
                  <button
                    key={conv.id}
                    onClick={() => handleSelectConversation(conv)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all relative ${
                      isSelected
                        ? "bg-amber-50/80 border-[#d4af37] shadow-sm"
                        : "bg-white hover:bg-gray-50 border-gray-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {clientInfo.avatarUrl ? (
                          <img
                            src={clientInfo.avatarUrl}
                            alt={clientInfo.fullName}
                            className="w-8 h-8 rounded-full object-cover border border-[#d4af37]/40 shadow-xs flex-shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-slate-800 to-[#0a0f1e] text-[#d4af37] font-bold text-xs flex items-center justify-center border border-[#d4af37]/30 shadow-xs flex-shrink-0">
                            {clientInfo.initial}
                          </div>
                        )}
                        <div className="truncate">
                          <div className="text-xs font-bold text-[#0a0f1e] truncate flex items-center gap-1.5">
                            {clientInfo.fullName}
                            {isNewUser && (
                              <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" title="Nouvel Inscrit" />
                            )}
                          </div>
                          {clientInfo.email && (
                            <div className="text-[10px] text-gray-400 truncate">
                              {clientInfo.email}
                            </div>
                          )}
                        </div>
                      </div>

                      <span
                        className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full flex-shrink-0 ${
                          isNewUser
                            ? "bg-blue-100 text-blue-800"
                            : conv.status === "open"
                            ? "bg-emerald-100 text-emerald-800"
                            : conv.status === "archived"
                            ? "bg-purple-100 text-purple-800"
                            : "bg-gray-200 text-gray-600"
                        }`}
                      >
                        {isNewUser ? "Nouveau" : conv.status === "open" ? "Ouvert" : conv.status === "archived" ? "Archivé" : "Fermé"}
                      </span>
                    </div>

                    <h4 className="text-xs font-medium text-gray-900 line-clamp-1 mb-2">
                      {conv.subject}
                    </h4>

                    <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-gray-100">
                      <span className="text-gray-400 text-[10px]">
                        {formatDate(conv.updated_at || conv.created_at)}
                      </span>

                      {isAssignedToMe ? (
                        <span className="text-amber-800 bg-amber-100/70 border border-amber-200 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
                          <UserCheck className="w-3 h-3 text-[#d4af37]" />
                          Mon dossier
                        </span>
                      ) : conv.agent_id ? (
                        <span
                          className="text-blue-800 bg-blue-50 border border-blue-200 text-[10px] font-semibold px-2 py-0.5 rounded-md flex items-center gap-1 max-w-[140px] truncate"
                        >
                          <User className="w-3 h-3 text-blue-600 flex-shrink-0" />
                          <span className="truncate">{assignedAgentName}</span>
                        </span>
                      ) : (
                        <span className="text-orange-700 bg-orange-50 border border-orange-200 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
                          {isNewUser ? <PlusCircle className="w-3 h-3 text-orange-500" /> : <UserX className="w-3 h-3 text-orange-500" />}
                          {isNewUser ? "À contacter" : "Non assigné"}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className={`lg:col-span-8 flex flex-col ${!selectedConversation ? "hidden lg:flex" : "flex"}`}>
          {selectedConversation && !selectedConversation.id.startsWith("new_") ? (
            <div className="flex flex-col h-full space-y-3">
              <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="lg:hidden">
                    <button
                      onClick={() => setSelectedConversation(null)}
                      className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-600"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    {getClientInfo(selectedConversation.client_id).avatarUrl ? (
                      <img
                        src={getClientInfo(selectedConversation.client_id).avatarUrl!}
                        alt={getClientInfo(selectedConversation.client_id).fullName}
                        className="w-10 h-10 rounded-full object-cover border-2 border-[#d4af37]/40 shadow-xs"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-slate-900 to-[#0a0f1e] text-[#d4af37] font-bold text-sm flex items-center justify-center border-2 border-[#d4af37]/30 shadow-xs">
                        {getClientInfo(selectedConversation.client_id).initial}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <strong className="text-sm font-bold text-[#0a0f1e]">
                          {getClientInfo(selectedConversation.client_id).fullName}
                        </strong>
                        <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-medium">
                          Compte Client
                        </span>
                      </div>
                      {getClientInfo(selectedConversation.client_id).email && (
                        <span className="text-xs text-gray-500 flex items-center gap-1">
                          <Mail className="w-3 h-3 text-gray-400" />
                          {getClientInfo(selectedConversation.client_id).email}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canAssign ? (
                    <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1">
                      <span className="text-[11px] font-medium text-gray-500">En charge :</span>
                      <select
                        value={selectedConversation.agent_id || ""}
                        onChange={(e) =>
                          handleAssignAgent(
                            selectedConversation.id,
                            e.target.value ? e.target.value : null
                          )
                        }
                        className="bg-transparent text-xs font-bold text-[#0a0f1e] focus:outline-none cursor-pointer"
                      >
                        <option value="">Non assigné (Libre)</option>
                        {teamMembers.map((m) => (
                          <option key={m.user_id} value={m.user_id}>
                            {m.full_name} ({m.role === "superadmin" ? "S.Admin" : m.role === "admin" ? "Admin" : "Agent"}) {m.user_id === user?.id ? "— (Moi)" : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1">
                      <span className="text-[11px] font-medium text-gray-500">En charge :</span>
                      <span className="text-xs font-bold text-[#0a0f1e]">
                        {teamMembers.find((m) => m.user_id === selectedConversation.agent_id)?.full_name || "Non assigné"}
                      </span>
                    </div>
                  )}

                  {canAssign && selectedConversation.agent_id !== user?.id && (
                    <button
                      onClick={() => handleAssignAgent(selectedConversation.id, user?.id || null)}
                      className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1"
                      title="M'assigner ce dossier"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-[#d4af37]" />
                      <span>M'assigner</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 h-[580px]">
                <EncryptedChat
                  conversation={selectedConversation}
                  currentUserId={user?.id || ""}
                  currentUserRole={userRole === "superadmin" ? "superadmin" : userRole === "admin" ? "admin" : "agent"}
                  partnerName={getClientInfo(selectedConversation.client_id).fullName}
                  onStatusChange={(newStatus) =>
                    handleStatusChange(selectedConversation.id, newStatus)
                  }
                />
              </div>
            </div>
          ) : (
            <div className="h-full min-h-[500px] bg-white rounded-2xl border border-gray-200 shadow-sm flex flex-col items-center justify-center p-8 text-center">
              <div className="w-16 h-16 rounded-2xl bg-slate-50 border border-gray-200 flex items-center justify-center mb-4">
                <MessageSquare className="w-8 h-8 text-[#d4af37]" />
              </div>
              <h3 className="text-lg font-bold text-[#0a0f1e]">
                Sélectionnez un dossier ou une conversation
              </h3>
              <p className="text-xs text-gray-500 max-w-sm mt-1">
                Choisissez un fil de discussion dans la colonne de gauche. S'il s'agit d'un nouveau client sans conversation, un clic initialisera la discussion de manière sécurisée.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}