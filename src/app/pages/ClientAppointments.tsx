// src/app/pages/ClientAppointments.tsx
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Calendar,
  Clock,
  MapPin,
  Video,
  User,
  Phone,
  ChevronDown,
  CheckCircle2,
  XCircle,
  UserCheck,
  QrCode,
  ShieldCheck,
  Send,
  Download,
  X,
  LandPlot,
  Share2,
} from "lucide-react";
import { useSupabaseAuth, supabase } from "../../hooks/useSupabaseAuth";
import { EmptyState } from "../components/EmptyState";
import Breadcrumb from "../components/Breadcrumb";
import { toast } from "sonner";
import type { Appointment } from "../../types/database.types";

interface ProxyMandateForm {
  proxyFullName: string;
  proxyRelation: string;
  proxyPhone: string;
  proxyIdNumber: string;
  targetLot: string;
  visitDate: string;
  visitTime: string;
  verificationNotes: string;
}

const INITIAL_MANDATE_FORM: ProxyMandateForm = {
  proxyFullName: "",
  proxyRelation: "Frère / Sœur / Parent",
  proxyPhone: "+242 ",
  proxyIdNumber: "",
  targetLot: "Parcelle 500 m² — Résidences Caraïbes (Kounda)",
  visitDate: "",
  visitTime: "10:00",
  verificationNotes: "Vérification du bornage physique, accès route CORAF et piquets de parcelle.",
};

export default function ClientAppointments() {
  const { user } = useSupabaseAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"upcoming" | "past">("upcoming");

  // États Modale Mandat Proche
  const [isMandateModalOpen, setIsMandateModalOpen] = useState(false);
  const [isSubmittingMandate, setIsSubmittingMandate] = useState(false);
  const [mandateForm, setMandateForm] = useState<ProxyMandateForm>(INITIAL_MANDATE_FORM);
  const [generatedPass, setGeneratedPass] = useState<{
    code: string;
    proxyName: string;
    proxyPhone: string;
    lot: string;
    date: string;
    time: string;
  } | null>(null);

  const CALENDLY_LINK = import.meta.env.VITE_CALENDLY_URL || "#";

  const fetchAppointments = async (isMounted = true) => {
    if (!user || !supabase) return;
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from("appointments")
        .select("*")
        .eq("user_id", user.id)
        .order("appointment_date", { ascending: true })
        .order("appointment_time", { ascending: true });

      if (error) throw error;
      if (data && isMounted) setAppointments(data);
    } catch (err) {
      console.error("Erreur chargement rendez-vous:", err);
    } finally {
      if (isMounted) setIsLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    fetchAppointments(isMounted);
    return () => {
      isMounted = false;
    };
  }, [user]);

  const toggleExpand = (id: string) => {
    setExpandedId((prevId) => (prevId === id ? null : id));
  };

  const isVideoLink = (url: string | undefined) => url?.includes("http");

  const getTypeLabel = (type?: string | null) => {
    switch (type) {
      case "visite":
        return "Visite de terrain / bien (ou Délégation Proche)";
      case "notaire":
        return "Rendez-vous notarial";
      case "reunion":
        return "Échange de conseil & stratégie";
      case "remise_cles":
        return "Cérémonie de remise des clés / Bornage";
      default:
        return "Rendez-vous MSF Congo";
    }
  };

  const getStatusBadge = (status?: string | null) => {
    switch (status) {
      case "planifie":
        return {
          label: "Confirmé & Planifié",
          icon: Clock,
          classes: "bg-[#d4af37]/10 text-[#8c7423] border-[#d4af37]/30",
        };
      case "termine":
        return {
          label: "Terminé",
          icon: CheckCircle2,
          classes: "bg-emerald-50 text-emerald-800 border-emerald-200",
        };
      case "annule":
        return {
          label: "Annulé",
          icon: XCircle,
          classes: "bg-rose-50 text-rose-700 border-rose-200",
        };
      default:
        return {
          label: "Planifié",
          icon: Clock,
          classes: "bg-blue-50 text-blue-700 border-blue-200",
        };
    }
  };

  const handleCreateMandate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !supabase) return;

    if (!mandateForm.proxyFullName.trim() || !mandateForm.visitDate) {
      toast.error("Veuillez renseigner le nom de votre proche et la date souhaitée.");
      return;
    }

    setIsSubmittingMandate(true);
    const mandateCode = `MSF-KOUNDA-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

    try {
      const locationDetails = [
        `Site : Kounda (Résidences Caraïbes) - Départ Siège MSF Pointe-Noire`,
        `Mandataire désigné : ${mandateForm.proxyFullName} (${mandateForm.proxyRelation})`,
        `Tél. Mandataire : ${mandateForm.proxyPhone}`,
        mandateForm.proxyIdNumber ? `Pièce d'identité : ${mandateForm.proxyIdNumber}` : null,
        `Code laissez-passer : ${mandateCode}`,
        mandateForm.verificationNotes ? `Points à contrôler : ${mandateForm.verificationNotes}` : null,
      ]
        .filter(Boolean)
        .join("\n");

      const { error } = await supabase.from("appointments").insert({
        user_id: user.id,
        title: `[Mandat Proche] ${mandateForm.targetLot} — Délégué : ${mandateForm.proxyFullName}`,
        appointment_date: mandateForm.visitDate,
        appointment_time: mandateForm.visitTime,
        location: locationDetails,
        type: "visite",
        status: "planifie",
        agent_name: "Équipe Terrain MSF Pointe-Noire (Transport & Bornage)",
        property_name: mandateForm.targetLot,
      });

      if (error) throw error;

      setGeneratedPass({
        code: mandateCode,
        proxyName: mandateForm.proxyFullName,
        proxyPhone: mandateForm.proxyPhone,
        lot: mandateForm.targetLot,
        date: mandateForm.visitDate,
        time: mandateForm.visitTime,
      });

      toast.success("Mandat de visite proche enregistré et Bon QR généré !");
      await fetchAppointments(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erreur lors de la création du mandat";
      console.error(err);
      toast.error(msg);
    } finally {
      setIsSubmittingMandate(false);
    }
  };

  const handleDownloadMandateVoucher = (pass: {
    code: string;
    proxyName: string;
    proxyPhone: string;
    lot: string;
    date: string;
    time: string;
  }) => {
    const voucherText = [
      "====================================================================",
      "           MAISONS SANS FRONTIÈRES CONGO (MSF CONGO)                ",
      "        BON OFFICIEL DE DÉLÉGATION DE VISITE TERRAIN (KOUNDA)       ",
      "====================================================================",
      "",
      `CODE LAISSEZ-PASSER : ${pass.code}`,
      `TITULAIRE DIASPORA  : ${user?.email || "Investisseur MSF"}`,
      "",
      "PROCHE MANDATÉ SUR PLACE (POINTE-NOIRE) :",
      `- Nom & Prénom      : ${pass.proxyName}`,
      `- Téléphone local   : ${pass.proxyPhone}`,
      "",
      "DÉTAILS DE L'INSPECTION FONCIÈRE :",
      `- Lot / Bien ciblé  : ${pass.lot}`,
      `- Date planifiée    : ${pass.date} à ${pass.time}`,
      "- Point de départ   : Direction MSF Congo, Pointe-Noire (Route CORAF)",
      "",
      "PROTOCOLE DE VÉRIFICATION CONTRADICTOIRE :",
      "[ ] Contrôle visuel des bornes béton et du numéro de parcelle",
      "[ ] Vérification des accès voirie et réseaux (Eau SNDE / Électricité)",
      "[ ] Prise de photos/vidéos en direct par le proche pour l'acquéreur",
      "[ ] Présentation de la copie du Titre Foncier Mère au siège MSF",
      "====================================================================",
    ].join("\n");

    const blob = new Blob([voucherText], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Bon_Visite_Proche_${pass.code}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast.success("Bon de visite officiel téléchargé.");
  };

  // Filtrage selon onglet
  const filteredAppointments = appointments.filter((apt) => {
    if (activeTab === "upcoming") {
      return (
        apt.status === "planifie" ||
        (!apt.status && apt.status !== "annule" && apt.status !== "termine")
      );
    }
    return apt.status === "termine" || apt.status === "annule";
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div>
          <Breadcrumb
            items={[
              { label: "Dashboard", path: "/client/dashboard" },
              { label: "Rendez-vous & Visites Terrain", path: "/client/appointments" },
            ]}
          />
          <h1 className="text-3xl md:text-4xl text-[#0a0f1e] mt-2 mb-2 font-bold tracking-tight">
            Visites Terrain & <span className="text-[#d4af37]">Délégation Proche</span>
          </h1>
          <p className="text-gray-600 text-sm md:text-base">
            Vous résidez à l'étranger ? Mandatez un membre de votre famille à Pointe-Noire pour inspecter votre terrain à Kounda avant tout paiement.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setGeneratedPass(null);
              setMandateForm(INITIAL_MANDATE_FORM);
              setIsMandateModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-gradient-to-r from-[#d4af37] to-[#c49f2c] text-[#0a0f1e] rounded-xl font-bold shadow-md hover:shadow-lg hover:shadow-[#d4af37]/25 transition-all text-sm cursor-pointer"
          >
            <UserCheck className="w-4 h-4" />
            Mandater un proche sur place (QR Code)
          </button>

          <a
            href={CALENDLY_LINK}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-[#0a0f1e] text-white hover:bg-[#1a2540] rounded-xl font-semibold transition-all text-sm"
          >
            <Calendar className="w-4 h-4 text-[#d4af37]" />
            Visio Conseiller (Calendly)
          </a>
        </div>
      </div>

      {/* Bandeau explicatif du dispositif Délégation Proche */}
      <div className="bg-gradient-to-r from-[#0a0f1e] via-[#131f3a] to-[#1e3a5f] rounded-2xl p-5 sm:p-6 text-white border border-[#d4af37]/30 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#d4af37]/20 border border-[#d4af37]/40 flex items-center justify-center shrink-0">
            <QrCode className="w-6 h-6 text-[#d4af37]" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                Service Exclusif Diaspora
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white">
              Faites vérifier le bornage de votre lot par un parent à Pointe-Noire
            </h2>
            <p className="text-xs sm:text-sm text-gray-300 mt-0.5 max-w-2xl">
              Générez un laissez-passer officiel avec QR Code pour votre représentant local. Notre équipe MSF Congo l'accueille à Pointe-Noire et l'accompagne sur le site des Résidences Caraïbes à Kounda pour constater les bornes en appel vidéo avec vous.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setGeneratedPass(null);
            setIsMandateModalOpen(true);
          }}
          className="px-4 py-2.5 bg-white/10 hover:bg-[#d4af37] hover:text-[#0a0f1e] text-white font-bold text-xs rounded-xl border border-white/20 transition-all shrink-0 cursor-pointer"
        >
          Créer un Bon de Visite Proche →
        </button>
      </div>

      {/* Onglets de navigation */}
      <div className="flex border-b border-gray-200 gap-4">
        <button
          onClick={() => setActiveTab("upcoming")}
          className={`pb-3 font-semibold text-sm transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "upcoming"
              ? "border-[#d4af37] text-[#0a0f1e]"
              : "border-transparent text-gray-400 hover:text-gray-700"
          }`}
        >
          <span>Visites & Mandats à venir</span>
          <span className="px-2 py-0.5 text-xs rounded-full bg-[#d4af37]/15 text-[#8c7423]">
            {appointments.filter((a) => a.status === "planifie").length}
          </span>
        </button>
        <button
          onClick={() => setActiveTab("past")}
          className={`pb-3 font-semibold text-sm transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "past"
              ? "border-[#d4af37] text-[#0a0f1e]"
              : "border-transparent text-gray-400 hover:text-gray-700"
          }`}
        >
          <span>Historique & Comptes-rendus</span>
          <span className="px-2 py-0.5 text-xs rounded-full bg-gray-100 text-gray-600">
            {
              appointments.filter(
                (a) => a.status === "termine" || a.status === "annule",
              ).length
            }
          </span>
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-5 md:p-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-8 h-8 border-3 border-[#d4af37] border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-gray-400 uppercase tracking-widest font-semibold">
              Recherche de vos visites et mandats...
            </p>
          </div>
        ) : filteredAppointments.length === 0 ? (
          <EmptyState
            icon={Calendar}
            title={
              activeTab === "upcoming"
                ? "Aucune visite ou délégation planifiée"
                : "Aucun historique"
            }
            description={
              activeTab === "upcoming"
                ? "Mandatez un proche à Pointe-Noire pour inspecter un lot à Kounda ou réservez un créneau visio avec un conseiller."
                : "Vos visites passées apparaîtront dans cette section."
            }
          />
        ) : (
          <div className="flex flex-col gap-4">
            {filteredAppointments.map((apt) => {
              const isExpanded = expandedId === apt.id;
              const isProxyVisit = (apt.title || "").includes("[Mandat Proche]");

              let localDate = "Date à confirmer";
              let localTime = "--:--";

              const rawDate = apt.appointment_date || apt.date;
              const rawTime = apt.appointment_time || apt.time;

              if (rawDate) {
                try {
                  const cleanDate = String(rawDate).trim();
                  const cleanTime = rawTime
                    ? String(rawTime).trim().substring(0, 5)
                    : "10:00";
                  const parts = cleanDate.split("-");
                  if (parts.length === 3) {
                    const year = parseInt(parts[0], 10);
                    const month = parseInt(parts[1], 10) - 1;
                    const day = parseInt(parts[2], 10);
                    const timeParts = cleanTime.split(":");
                    const hour = parseInt(timeParts[0] || "0", 10);
                    const minute = parseInt(timeParts[1] || "0", 10);
                    const dateObj = new Date(year, month, day, hour, minute);

                    if (!isNaN(dateObj.getTime())) {
                      localDate = dateObj.toLocaleDateString("fr-FR", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      });
                      localTime = dateObj.toLocaleTimeString("fr-FR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      });
                    }
                  }
                } catch (e) {
                  console.error("Erreur de formatage de date", e);
                }
              }

              const statusBadge = getStatusBadge(apt.status);
              const StatusIcon = statusBadge.icon;

              return (
                <motion.div
                  key={apt.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`border rounded-xl transition-[border-color,box-shadow,background-color] duration-200 overflow-hidden flex flex-col ${
                    isExpanded
                      ? "border-[#d4af37] shadow-md bg-[#faf8f2]/40"
                      : "border-gray-200 hover:border-[#d4af37]/60 bg-white"
                  }`}
                >
                  <button
                    onClick={() => toggleExpand(apt.id)}
                    className="w-full p-4 sm:p-5 text-left flex items-start justify-between gap-4 focus:outline-none cursor-pointer"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      <div
                        className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 ${
                          isProxyVisit
                            ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                            : "bg-gradient-to-br from-[#d4af37]/15 to-[#f4e3b2]/20 border-[#d4af37]/25 text-[#8c7423]"
                        }`}
                      >
                        {isProxyVisit ? (
                          <UserCheck className="w-6 h-6" />
                        ) : (
                          <Calendar className="w-6 h-6" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          {isProxyVisit && (
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                              Mandat Proche Terrain
                            </span>
                          )}
                          <span className="text-xs text-gray-500 font-medium">
                            {getTypeLabel(apt.type)}
                          </span>
                        </div>
                        <h3 className="text-base sm:text-lg font-bold text-[#0a0f1e] leading-snug break-words">
                          {apt.title || apt.property_name || "Rencontre MSF Congo"}
                        </h3>

                        <div className="flex flex-wrap items-center gap-3 mt-2 text-xs sm:text-sm font-medium text-gray-700">
                          <div className="flex items-center gap-1.5">
                            <Clock className="w-4 h-4 text-[#d4af37]" />
                            <span className="capitalize">{localDate}</span>
                            <span className="text-gray-400">à</span>
                            <span className="font-semibold">{localTime}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 border rounded-full text-xs font-bold ${statusBadge.classes}`}
                      >
                        <StatusIcon className="w-3.5 h-3.5" />
                        <span>{statusBadge.label}</span>
                      </span>
                      <ChevronDown
                        className={`w-5 h-5 text-gray-400 transition-transform duration-300 ${
                          isExpanded ? "rotate-180 text-[#d4af37]" : ""
                        }`}
                      />
                    </div>
                  </button>

                  <AnimatePresence>
                    {isExpanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="border-t border-gray-100 bg-white"
                      >
                        <div className="p-5 space-y-4">
                          <div className="flex items-start gap-3">
                            {isVideoLink(apt.location) ? (
                              <Video className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
                            ) : (
                              <MapPin className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0">
                              <p className="text-[11px] text-gray-400 font-bold uppercase tracking-wider mb-1">
                                Détails & Mandat d'inspection
                              </p>
                              {isVideoLink(apt.location) ? (
                                <a
                                  href={apt.location}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-blue-600 font-semibold hover:underline break-all text-sm"
                                >
                                  Rejoindre le salon de visioconférence
                                </a>
                              ) : (
                                <p className="text-[#0a0f1e] font-medium text-sm whitespace-pre-line break-words">
                                  {apt.location ||
                                    "Adresse à confirmer avec votre conseiller"}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-start gap-3">
                            <User className="w-5 h-5 text-[#d4af37] shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <p className="text-[11px] text-gray-400 font-bold uppercase tracking-wider mb-1">
                                Équipe MSF Dédiée sur place
                              </p>
                              <p className="text-[#0a0f1e] font-semibold text-sm">
                                {apt.agent_name || "Direction Immobilière MSF Congo"}
                              </p>
                              <a
                                href="tel:+242064588618"
                                className="inline-flex items-center gap-1.5 text-xs text-gray-600 hover:text-[#d4af37] font-medium mt-1 transition-colors"
                              >
                                <Phone className="w-3.5 h-3.5 text-[#d4af37]" />{" "}
                                +242 06 458 8618
                              </a>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* ══════════════════ MODALE : MANDATER UN PROCHE SUR PLACE (BON QR CODE) ══════════════════ */}
      <AnimatePresence>
        {isMandateModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setIsMandateModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden"
            >
              {/* Header */}
              <div className="px-6 py-4 bg-gradient-to-r from-[#0a0f1e] to-[#1a2540] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#d4af37]/20 border border-[#d4af37]/40 flex items-center justify-center">
                    <UserCheck className="w-5 h-5 text-[#d4af37]" />
                  </div>
                  <div>
                    <h2 className="text-white font-bold text-base sm:text-lg">
                      Mandater un proche à Pointe-Noire
                    </h2>
                    <p className="text-xs text-gray-300">
                      Inspection contradictoire du bornage et des titres sur le site de Kounda
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMandateModalOpen(false)}
                  className="p-1.5 text-gray-400 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-6">
                {generatedPass ? (
                  /* ── ÉCRAN DE CONFIRMATION AVEC BON QR CODE GÉNÉRÉ ── */
                  <div className="space-y-5">
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center gap-3 text-emerald-900">
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                      <div className="text-xs sm:text-sm">
                        <p className="font-bold">
                          Laissez-passer officiel généré avec succès !
                        </p>
                        <p className="text-emerald-700">
                          Transmettez ce bon à <strong>{generatedPass.proxyName}</strong> et confirmez la prise en charge sur WhatsApp.
                        </p>
                      </div>
                    </div>

                    {/* Carte Bon QR Code */}
                    <div className="bg-gradient-to-br from-[#0a0f1e] to-[#1a2540] text-white rounded-2xl p-6 border border-[#d4af37]/40 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-6">
                      <div className="space-y-2 text-left flex-1">
                        <span className="text-[10px] uppercase tracking-widest text-[#d4af37] font-bold">
                          BON D'INSPECTION FONCIÈRE • MSF CONGO
                        </span>
                        <h3 className="text-xl font-black text-white">
                          Réf : {generatedPass.code}
                        </h3>
                        <div className="text-xs text-gray-300 space-y-1 pt-2 border-t border-white/10">
                          <p>
                            <strong className="text-white">Mandataire :</strong>{" "}
                            {generatedPass.proxyName} ({generatedPass.proxyPhone})
                          </p>
                          <p>
                            <strong className="text-white">Bien ciblé :</strong>{" "}
                            {generatedPass.lot}
                          </p>
                          <p>
                            <strong className="text-white">Créneau :</strong>{" "}
                            {generatedPass.date} à {generatedPass.time}
                          </p>
                        </div>
                      </div>

                      {/* QR Code Visuel dynamique via API SVG sécurisée */}
                      <div className="bg-white p-3 rounded-xl shrink-0 flex flex-col items-center">
                        <img
                          src={`https://api.qrserver.com/v1/create-qr-code/?size=130x130&data=${encodeURIComponent(
                            `MSF-MANDAT:${generatedPass.code}|PROCHE:${generatedPass.proxyName}|LOT:${generatedPass.lot}|DATE:${generatedPass.date}`,
                          )}`}
                          alt="QR Code Mandat MSF"
                          className="w-28 h-28"
                        />
                        <span className="text-[9px] font-bold text-[#0a0f1e] mt-1 uppercase tracking-wider">
                          Vérification Terrain
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => handleDownloadMandateVoucher(generatedPass)}
                        className="py-3 px-4 bg-gray-100 hover:bg-gray-200 text-[#0a0f1e] font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors"
                      >
                        <Download className="w-4 h-4" />
                        Télécharger le Bon Officiel
                      </button>

                      <a
                        href={`https://wa.me/33759281752?text=${encodeURIComponent(
                          `Bonjour MSF Congo, je viens de générer le Bon de Visite Proche [${generatedPass.code}] pour mon représentant à Pointe-Noire : ${generatedPass.proxyName} (Tél : ${generatedPass.proxyPhone}), afin de visiter "${generatedPass.lot}" le ${generatedPass.date} à ${generatedPass.time}. Merci de coordonner son accueil.`,
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-3 px-4 bg-[#25D366] hover:bg-[#20bd5a] text-white font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors shadow-md"
                      >
                        <Share2 className="w-4 h-4" />
                        Notifier l'équipe MSF (WhatsApp)
                      </a>
                    </div>
                  </div>
                ) : (
                  /* ── FORMULAIRE DE CRÉATION DU MANDAT PROCHE ── */
                  <form onSubmit={handleCreateMandate} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          Nom complet du proche sur place <span className="text-red-500">*</span>
                        </label>
                        <input
                          required
                          type="text"
                          value={mandateForm.proxyFullName}
                          onChange={(e) =>
                            setMandateForm((f) => ({
                              ...f,
                              proxyFullName: e.target.value,
                            }))
                          }
                          placeholder="Ex: Jean-Claude Makosso"
                          className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          Lien avec vous
                        </label>
                        <select
                          value={mandateForm.proxyRelation}
                          onChange={(e) =>
                            setMandateForm((f) => ({
                              ...f,
                              proxyRelation: e.target.value,
                            }))
                          }
                          className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                        >
                          <option value="Frère / Sœur / Parent">
                            Frère / Sœur / Parent (Famille)
                          </option>
                          <option value="Conjoint(e)">Conjoint(e)</option>
                          <option value="Notaire / Avocat / Géomètre">
                            Notaire / Avocat / Géomètre mandaté
                          </option>
                          <option value="Ami de confiance">Ami de confiance</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          Téléphone WhatsApp du proche au Congo <span className="text-red-500">*</span>
                        </label>
                        <input
                          required
                          type="tel"
                          value={mandateForm.proxyPhone}
                          onChange={(e) =>
                            setMandateForm((f) => ({
                              ...f,
                              proxyPhone: e.target.value,
                            }))
                          }
                          placeholder="+242 06 000 0000"
                          className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          N° Pièce d'identité du proche (pour l'accès site)
                        </label>
                        <input
                          type="text"
                          value={mandateForm.proxyIdNumber}
                          onChange={(e) =>
                            setMandateForm((f) => ({
                              ...f,
                              proxyIdNumber: e.target.value,
                            }))
                          }
                          placeholder="CNI ou Passeport (Optionnel)"
                          className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-gray-700 mb-1 flex items-center gap-1.5">
                          <LandPlot className="w-4 h-4 text-[#d4af37]" />
                          Terrain ou propriété à inspecter <span className="text-red-500">*</span>
                        </label>
                        <select
                          value={mandateForm.targetLot}
                          onChange={(e) =>
                            setMandateForm((f) => ({
                              ...f,
                              targetLot: e.target.value,
                            }))
                          }
                          className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                        >
                          <option value="Parcelle 500 m² — Résidences Caraïbes (Kounda) • 7,5M FCFA">
                            Parcelle 500 m² — Résidences Caraïbes (Kounda) • 7,5M FCFA
                          </option>
                          <option value="Lot d'Angle 800 m² — Vue Mer Kounda • 12M FCFA">
                            Lot d'Angle 800 m² — Vue Mer Kounda • 12M FCFA
                          </option>
                          <option value="Villa témoin & chantier T2/T3 — Kounda">
                            Villa témoin & chantier T2/T3 — Kounda
                          </option>
                          <option value="Consultation du Titre Foncier Mère au Siège MSF Pointe-Noire">
                            Consultation du Titre Foncier Mère au Siège MSF Pointe-Noire
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          Date souhaitée de visite <span className="text-red-500">*</span>
                        </label>
                        <input
                          required
                          type="date"
                          value={mandateForm.visitDate}
                          onChange={(e) =>
                            setMandateForm((f) => ({
                              ...f,
                              visitDate: e.target.value,
                            }))
                          }
                          className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          Heure de départ (Siège MSF Pointe-Noire)
                        </label>
                        <select
                          value={mandateForm.visitTime}
                          onChange={(e) =>
                            setMandateForm((f) => ({
                              ...f,
                              visitTime: e.target.value,
                            }))
                          }
                          className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                        >
                          <option value="09:00">09:00 — Départ groupé matin</option>
                          <option value="10:30">10:30 — Visite fin de matinée</option>
                          <option value="14:30">14:30 — Visite après-midi</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          Consignes de vérification pour votre proche & l'agent MSF
                        </label>
                        <textarea
                          rows={2}
                          value={mandateForm.verificationNotes}
                          onChange={(e) =>
                            setMandateForm((f) => ({
                              ...f,
                              verificationNotes: e.target.value,
                            }))
                          }
                          className="w-full px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none resize-none"
                        />
                      </div>
                    </div>

                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
                      <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        Lors de la visite sur le terrain à Kounda, notre agent réalisera un appel vidéo WhatsApp en direct avec vous et votre proche devant les bornes de votre parcelle.
                      </span>
                    </div>

                    <div className="flex gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsMandateModalOpen(false)}
                        className="flex-1 py-3 border border-gray-200 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-50"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmittingMandate}
                        className="flex-1 py-3 bg-gradient-to-r from-[#d4af37] to-[#f4e3b2] text-[#0a0f1e] rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:shadow-lg transition-all disabled:opacity-50"
                      >
                        <Send className="w-4 h-4" />
                        {isSubmittingMandate
                          ? "Émission du Bon QR..."
                          : "Générer le Bon de Visite QR"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}