// src/app/pages/admin/PropertiesManagement.tsx
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "motion/react";
import {
  Building2,
  Plus,
  Search,
  Edit2,
  Trash2,
  X,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Bed,
  Bath,
  Maximize,
  MapPin,
  ArrowUp,
  ArrowDown,
  Star,
  Image as ImageIcon,
  LandPlot,
  ShieldCheck,
  Sparkles,
  CheckSquare,
} from "lucide-react";
import { supabase, useSupabaseAuth } from "../../../hooks/useSupabaseAuth";
import { toast } from "sonner";

// ─── Types ────────────────────────────────────────────────────────────────────
interface Property {
  id: string;
  title: string;
  location: string;
  price: number;
  image?: string;
  images?: string[];
  description?: string;
  beds?: number;
  baths?: number;
  sqft?: number;
  type?: string;
  tag?: string;
  status?: string;
  created_at: string;
  features?: string[];
}

interface PropertyImage {
  url: string;
  description: string;
}

type FormData = Omit<Property, "id" | "created_at" | "images"> & {
  images: PropertyImage[];
  features: string;
  lotNumber: string;
  sectorBlock: string;
  landTitleStatus: string;
  topography: string;
  viabilisationChecks: string[];
};

const VIABILISATION_OPTIONS = [
  "Titre Foncier Mère Certifié",
  "Bornage contradictoire effectué",
  "Accès Route Côtière CORAF (15 min centre-ville)",
  "Réseau Eau (SNDE) en bordure",
  "Réseau Électrique (E2C) en bordure",
  "Voirie terrassée & drainée",
  "Zone constructible immédiatement (R+1 / R+2)",
  "Éligible Délégation Visite Proche",
];

// Utilitaires de parsing sécurisé pour les images
const parseImage = (img: string | PropertyImage): PropertyImage => {
  if (typeof img === "object" && img !== null && "url" in img) {
    return { url: img.url, description: img.description || "" };
  }
  try {
    const parsed = JSON.parse(String(img));
    if (parsed && typeof parsed === "object" && parsed.url) {
      return { url: parsed.url, description: parsed.description || "" };
    }
  } catch {
    // URL simple
  }
  return { url: String(img), description: "" };
};

const serializeImages = (imgs: PropertyImage[]): PropertyImage[] => {
  return imgs;
};

// ─── Constants ────────────────────────────────────────────────────────────────
const PAGE_SIZE = 12;

const STATUS_STYLES: Record<string, string> = {
  disponible: "bg-green-100 text-green-700 border-green-200",
  reserve: "bg-amber-100 text-amber-700 border-amber-200",
  vendu: "bg-red-100 text-red-700 border-red-200",
};
const STATUS_LABELS: Record<string, string> = {
  disponible: "Disponible",
  reserve: "Réservé",
  vendu: "Vendu",
};

const EMPTY_FORM: FormData = {
  title: "",
  location: "Kounda - Résidences Caraïbes, Pointe-Noire",
  price: 7500000,
  image: "",
  images: [],
  description: "",
  beds: undefined,
  baths: undefined,
  sqft: 500,
  type: "terrain",
  tag: "Titre Foncier Garanti",
  status: "disponible",
  features: "",
  lotNumber: "",
  sectorBlock: "Zone A - Littoral Kounda",
  landTitleStatus: "Titre Foncier Mère — Morcellement notarié immédiat",
  topography: "Terrain plat sablo-argileux hors d'eau",
  viabilisationChecks: [
    "Titre Foncier Mère Certifié",
    "Bornage contradictoire effectué",
    "Accès Route Côtière CORAF (15 min centre-ville)",
    "Voirie terrassée & drainée",
    "Éligible Délégation Visite Proche",
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
export default function PropertiesManagement() {
  const { isAdmin, userRole } = useSupabaseAuth();
  const queryClient = useQueryClient();

  const [searchText, setSearchText] = useState<string>("");
  const [filterType, setFilterType] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [page, setPage] = useState<number>(0);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingProp, setEditingProp] = useState<Property | null>(null);
  const [formData, setFormData] = useState<FormData>(EMPTY_FORM);
  const [isUploadingImage, setIsUploadingImage] = useState<boolean>(false);

  // Modèles pré-configurés pour faciliter le travail de saisie de l'agent
  const applyPreset = (preset: "kounda_500" | "kounda_800" | "villa_prestige") => {
    if (preset === "kounda_500") {
      setFormData((prev) => ({
        ...prev,
        type: "terrain",
        title: "Parcelle Viabilisée 500 m² — Résidences Caraïbes (Kounda)",
        location: "Kounda - Résidences Caraïbes, Pointe-Noire",
        price: 7500000,
        sqft: 500,
        beds: undefined,
        baths: undefined,
        tag: "Titre Foncier • Offre Diaspora",
        status: "disponible",
        sectorBlock: "Secteur Résidentiel A - Kounda",
        landTitleStatus: "Titre Foncier Mère Certifié — Acte notarié individuel",
        topography: "Terrain plat viabilisé, borné avec piquets béton",
        viabilisationChecks: [
          "Titre Foncier Mère Certifié",
          "Bornage contradictoire effectué",
          "Accès Route Côtière CORAF (15 min centre-ville)",
          "Réseau Eau (SNDE) en bordure",
          "Réseau Électrique (E2C) en bordure",
          "Voirie terrassée & drainée",
          "Éligible Délégation Visite Proche",
        ],
        description:
          "Terrain nu viabilisé et borné de 500 m² situé au sein du programme Résidences Caraïbes à Kounda (Pointe-Noire), à 15 minutes du centre-ville par la route côtière CORAF. Idéal pour la construction d'une résidence familiale ou d'un projet locatif T2/T3 à fort rendement. Sécurisation juridique totale : Titre Foncier mère détenu par MSF Congo, cession par-devant notaire et possibilité de faire visiter la parcelle par un proche sur place avant tout engagement.",
      }));
      toast.success("Modèle « Terrain Kounda 500 m² (7,5M FCFA) » appliqué !");
    } else if (preset === "kounda_800") {
      setFormData((prev) => ({
        ...prev,
        type: "terrain",
        title: "Lot d'Angle Panoramique 800 m² — Vue Baie de Kounda",
        location: "Kounda - Corniche Caraïbes, Pointe-Noire",
        price: 12000000,
        sqft: 800,
        beds: undefined,
        baths: undefined,
        tag: "Lot d'Angle • Vue Mer",
        status: "disponible",
        sectorBlock: "Secteur Corniche B - Vue Océan",
        landTitleStatus: "Titre Foncier Mère Certifié — Morcellement Prioritaire",
        topography: "Dominant avec vue dégagée sur la baie, hors zone inondable",
        viabilisationChecks: [...VIABILISATION_OPTIONS],
        description:
          "Parcelle d'angle premium de 800 m² avec vue dégagée vers la baie et le port de Pointe-Noire. Située dans l'îlot résidentiel haut standing des Résidences Caraïbes à Kounda. Parfaitement adaptée pour une villa de prestige ou un petit immeuble de rapport R+2. Livrée bornée avec certificat de localisation et dossier notarial complet.",
      }));
      toast.success("Modèle « Lot d'Angle 800 m² (12M FCFA) » appliqué !");
    } else if (preset === "villa_prestige") {
      setFormData((prev) => ({
        ...prev,
        type: "villa",
        title: "Villa Contemporaine T4 — Résidences Caraïbes",
        location: "Kounda - Résidences Caraïbes, Pointe-Noire",
        price: 85000000,
        sqft: 240,
        beds: 3,
        baths: 3,
        tag: "Clé en main • Garantie Décennale",
        status: "disponible",
        lotNumber: "",
        sectorBlock: "",
        viabilisationChecks: [],
        features:
          "Titre Foncier Individuel inclus\nSuivi de chantier mensuel par drone\nArchitecture tropicale moderne\nJardin privatif clôturé\nRaccordement Eau SNDE & Électricité E2C\nPossibilité de gestion locative",
        description:
          "Villa contemporaine construite aux normes internationales au cœur de la nouvelle ville de Kounda. Pensée pour les investisseurs de la diaspora recherchant un bien clé en main sécurisé, avec suivi d'avancement étape par étape et garantie notariale intégrale.",
      }));
      toast.success("Modèle « Villa Clé en Main » appliqué !");
    }
  };

  // Téléversement d'image depuis l'ordinateur
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (!supabase) {
      toast.error("Client Supabase non initialisé.");
      return;
    }

    setIsUploadingImage(true);
    let uploadedCount = 0;
    const newUrls: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
          toast.error(`Le fichier "${file.name}" n'est ni une image ni une vidéo valide.`);
          continue;
        }

        if (file.size > 25 * 1024 * 1024) {
          toast.error(`Le média "${file.name}" dépasse la limite de 25 Mo.`);
          continue;
        }

        const fileExt = file.name.split(".").pop();
        const fileName = `${Date.now()}_${Math.random().toString(36).substring(2, 9)}.${fileExt}`;
        const filePath = `property-images/${fileName}`;

        const propertiesBucket =
          import.meta.env.VITE_PROPERTIES_BUCKET || "make-3c1961a2-properties";
        const { error: uploadError } = await supabase.storage
          .from(propertiesBucket)
          .upload(filePath, file, {
            cacheControl: "3600",
            upsert: false,
          });

        if (uploadError) {
          console.error(`Erreur d'envoi pour ${file.name}:`, uploadError);
          continue;
        }

        const {
          data: { publicUrl },
        } = supabase.storage.from(propertiesBucket).getPublicUrl(filePath);

        newUrls.push(publicUrl);
        uploadedCount++;
      }

      if (newUrls.length > 0) {
        setFormData((prev) => ({
          ...prev,
          image: prev.image ? prev.image : newUrls[0],
          images: [
            ...(prev.images || []),
            ...newUrls.map((url) => ({ url, description: "" })),
          ],
        }));
        toast.success(`${uploadedCount} image(s) téléversée(s) avec succès !`);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erreur inconnue";
      console.error("[ImageUpload] Erreur :", err);
      toast.error(`Échec du téléversement : ${message}`);
    } finally {
      setIsUploadingImage(false);
    }
  };

  // ── Fetch avec React Query ──────────────────────────────────────────────────
  const { data: properties = [], isLoading } = useQuery({
    queryKey: ["admin-properties"],
    queryFn: async () => {
      if (!supabase) return [];
      const { data, error } = await supabase
        .from("properties")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data || []) as Property[];
    },
  });

  // ── Mutations avec React Query ──────────────────────────────────────────────
  const upsertMutation = useMutation({
    mutationFn: async (payload: Partial<Property> & { id?: string }) => {
      if (!supabase) throw new Error("Non connecté");

      if (payload.id) {
        const { id, ...updateData } = payload;
        const { error } = await supabase
          .from("properties")
          .update(updateData)
          .eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("properties")
          .insert(payload)
          .select()
          .single();
        if (error) throw error;
        return data;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-properties"] });
      queryClient.invalidateQueries({ queryKey: ["featured-properties"] });
      queryClient.invalidateQueries({ queryKey: ["admin_dashboard_stats"] });
      toast.success(
        editingProp ? "Propriété mise à jour." : "Nouvelle propriété ajoutée au catalogue.",
      );
      closeModal();
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : "Erreur lors de l'enregistrement";
      toast.error(`Échec de l'opération : ${message}`);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!supabase) throw new Error("Non connecté");

      try {
        await supabase.from("favorites").delete().eq("property_id", id);
      } catch (favErr) {
        console.warn("[PropertiesManagement] Nettoyage favoris associé:", favErr);
      }

      const { error } = await supabase.from("properties").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData(
        ["admin-properties"],
        (old: Property[] | undefined) =>
          old ? old.filter((p) => p.id !== deletedId) : [],
      );
      queryClient.invalidateQueries({ queryKey: ["admin-properties"] });
      queryClient.invalidateQueries({ queryKey: ["featured-properties"] });
      queryClient.invalidateQueries({ queryKey: ["admin_dashboard_stats"] });
      toast.success("Propriété supprimée avec succès du catalogue.");
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : "Opération impossible";
      toast.error(`Erreur de suppression : ${message}`);
    },
  });

  // ── Filtres côté client ─────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    return properties.filter((p) => {
      const matchSearch =
        !searchText ||
        p.title?.toLowerCase().includes(searchText.toLowerCase()) ||
        p.location?.toLowerCase().includes(searchText.toLowerCase());
      const matchType = filterType === "all" || p.type === filterType;
      const matchStatus = filterStatus === "all" || p.status === filterStatus;
      return matchSearch && matchType && matchStatus;
    });
  }, [properties, searchText, filterType, filterStatus]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const resetPage = () => setPage(0);

  // ── Modal helpers ──────────────────────────────────────────────────────────
  const openAdd = (defaultType: "terrain" | "villa" = "terrain") => {
    setEditingProp(null);
    if (defaultType === "terrain") {
      setFormData(EMPTY_FORM);
    } else {
      setFormData({
        ...EMPTY_FORM,
        type: "villa",
        price: 85000000,
        sqft: 250,
        beds: 4,
        baths: 3,
        tag: "Clé en Main",
        viabilisationChecks: [],
      });
    }
    setIsModalOpen(true);
  };

  const openEdit = (p: Property) => {
    setEditingProp(p);
    const existingFeatures = Array.isArray(p.features) ? p.features : [];
    const lotFeature = existingFeatures.find((f) => f.startsWith("Lot N° : "));
    const sectorFeature = existingFeatures.find((f) => f.startsWith("Secteur : "));
    const titleStatusFeature = existingFeatures.find((f) => f.startsWith("Statut Foncier : "));
    const topoFeature = existingFeatures.find((f) => f.startsWith("Topographie : "));

    const checks = existingFeatures.filter((f) => VIABILISATION_OPTIONS.includes(f));
    const customFeatures = existingFeatures.filter(
      (f) =>
        !f.startsWith("Lot N° : ") &&
        !f.startsWith("Secteur : ") &&
        !f.startsWith("Statut Foncier : ") &&
        !f.startsWith("Topographie : ") &&
        !VIABILISATION_OPTIONS.includes(f),
    );

    setFormData({
      title: p.title,
      location: p.location,
      price: p.price,
      image: p.image || "",
      images: (p.images || []).map(parseImage),
      description: p.description || "",
      beds: p.beds,
      baths: p.baths,
      sqft: p.sqft,
      type: p.type || "terrain",
      tag: p.tag || "",
      status: p.status || "disponible",
      features: customFeatures.join("\n"),
      lotNumber: lotFeature ? lotFeature.replace("Lot N° : ", "") : "",
      sectorBlock: sectorFeature ? sectorFeature.replace("Secteur : ", "") : "Zone A - Littoral Kounda",
      landTitleStatus: titleStatusFeature
        ? titleStatusFeature.replace("Statut Foncier : ", "")
        : "Titre Foncier Mère — Morcellement notarié immédiat",
      topography: topoFeature ? topoFeature.replace("Topographie : ", "") : "Terrain plat sablo-argileux hors d'eau",
      viabilisationChecks: checks.length > 0 ? checks : EMPTY_FORM.viabilisationChecks,
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingProp(null);
  };

  const toggleViabilisationCheck = (option: string) => {
    setFormData((prev) => {
      const exists = prev.viabilisationChecks.includes(option);
      return {
        ...prev,
        viabilisationChecks: exists
          ? prev.viabilisationChecks.filter((item) => item !== option)
          : [...prev.viabilisationChecks, option],
      };
    });
  };

  // Actions sur les images
  const moveImage = (index: number, direction: "up" | "down") => {
    const newImages = [...(formData.images || [])];
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newImages.length) return;

    const temp = newImages[index];
    newImages[index] = newImages[targetIndex];
    newImages[targetIndex] = temp;

    setFormData((f) => ({ ...f, images: newImages }));
  };

  const removeImage = (index: number) => {
    const newImages = [...(formData.images || [])];
    const removedImg = newImages.splice(index, 1)[0];

    setFormData((f) => ({
      ...f,
      images: newImages,
      image: f.image === removedImg.url ? newImages[0]?.url || "" : f.image,
    }));
  };

  const updateImageDescription = (index: number, description: string) => {
    const newImages = [...(formData.images || [])];
    if (newImages[index]) {
      newImages[index] = { ...newImages[index], description };
      setFormData((f) => ({ ...f, images: newImages }));
    }
  };

  const setAsMainImage = (url: string) => {
    setFormData((f) => ({ ...f, image: url }));
    toast.success("Image principale mise à jour.");
  };

  // ── Submit ─────────────────────────────────────────────────────────────────
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const manualFeatures = formData.features
      .split(/[,\n]+/)
      .map((f) => f.trim())
      .filter((f) => f.length > 0);

    const structuredLandFeatures: string[] = [];
    if (formData.type === "terrain" || formData.type === "lotti") {
      if (formData.lotNumber.trim()) {
        structuredLandFeatures.push(`Lot N° : ${formData.lotNumber.trim()}`);
      }
      if (formData.sectorBlock.trim()) {
        structuredLandFeatures.push(`Secteur : ${formData.sectorBlock.trim()}`);
      }
      if (formData.landTitleStatus.trim()) {
        structuredLandFeatures.push(`Statut Foncier : ${formData.landTitleStatus.trim()}`);
      }
      if (formData.topography.trim()) {
        structuredLandFeatures.push(`Topographie : ${formData.topography.trim()}`);
      }
      structuredLandFeatures.push(...formData.viabilisationChecks);
    }

    const combinedFeatures = Array.from(
      new Set([...structuredLandFeatures, ...manualFeatures]),
    );

    const isLand = formData.type === "terrain" || formData.type === "lotti";

    const payload: Partial<Property> & { id?: string } = {
      ...(editingProp ? { id: editingProp.id } : {}),
      title: formData.title,
      location: formData.location,
      price: Number(formData.price),
      image: formData.image ? formData.image : undefined,
      images: serializeImages(formData.images || []) as unknown as string[],
      description: formData.description || "",
      beds: isLand ? 0 : formData.beds ? Number(formData.beds) : undefined,
      baths: isLand ? 0 : formData.baths ? Number(formData.baths) : undefined,
      sqft: formData.sqft ? Number(formData.sqft) : undefined,
      type: formData.type,
      tag: formData.tag ? formData.tag : undefined,
      status: formData.status,
      features: combinedFeatures,
    };

    upsertMutation.mutate(payload);
  };

  // ── Delete ─────────────────────────────────────────────────────────────────
  const handleDelete = (p: Property) => {
    if (!window.confirm(`Supprimer définitivement "${p.title}" du catalogue ?`))
      return;
    deleteMutation.mutate(p.id);
  };

  const pricePerSqm =
    formData.sqft && formData.sqft > 0 && formData.price > 0
      ? Math.round(formData.price / formData.sqft)
      : null;

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto">
      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl text-[#0a0f1e] font-bold">
            Catalogue Terrains & Propriétés
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            {filtered.length} bien{filtered.length !== 1 ? "s" : ""} référencé
            {filtered.length !== 1 ? "s" : ""} • Saisie assistée Kounda & Tchikobo
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => openAdd("terrain")}
            className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-[#d4af37] to-[#f4e3b2] text-[#0a0f1e] rounded-xl font-bold hover:shadow-lg hover:shadow-[#d4af37]/30 transition-all text-sm"
          >
            <LandPlot className="w-4 h-4" /> + Ajouter un Terrain Titré
          </button>
          <button
            onClick={() => openAdd("villa")}
            className="flex items-center gap-2 px-4 py-2.5 bg-[#0a0f1e] text-white rounded-xl font-semibold hover:bg-[#1a2540] transition-all text-sm"
          >
            <Plus className="w-4 h-4 text-[#d4af37]" /> Ajouter une Villa / Immeuble
          </button>
        </div>
      </div>

      {/* ── Filtres ── */}
      <div className="flex flex-col md:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Rechercher par titre, numéro de lot, localisation…"
            value={searchText}
            onChange={(e) => {
              setSearchText(e.target.value);
              resetPage();
            }}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-[#0a0f1e] placeholder:text-gray-400 focus:border-[#d4af37] focus:outline-none transition-colors"
          />
        </div>
        <select
          value={filterType}
          onChange={(e) => {
            setFilterType(e.target.value);
            resetPage();
          }}
          className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
        >
          <option value="all">Tous les types</option>
          <option value="terrain">Terrains Viabilisés</option>
          <option value="villa">Villas</option>
          <option value="appartement">Appartements / Locatif</option>
        </select>
        <select
          value={filterStatus}
          onChange={(e) => {
            setFilterStatus(e.target.value);
            resetPage();
          }}
          className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
        >
          <option value="all">Tous les statuts</option>
          <option value="disponible">Disponible</option>
          <option value="reserve">Réservé</option>
          <option value="vendu">Vendu</option>
        </select>
      </div>

      {/* ── Grille ── */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="bg-white rounded-2xl border border-gray-200 overflow-hidden animate-pulse"
            >
              <div className="h-40 bg-gray-200" />
              <div className="p-4 space-y-2">
                <div className="h-4 bg-gray-200 rounded w-3/4" />
                <div className="h-3 bg-gray-200 rounded w-1/2" />
                <div className="h-4 bg-gray-200 rounded w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ) : paginated.length === 0 ? (
        <div className="py-24 flex flex-col items-center gap-4 text-center bg-white rounded-2xl border border-gray-200">
          <LandPlot className="w-16 h-16 text-gray-300" />
          <p className="text-gray-600 font-bold">Aucune propriété ou parcelle trouvée</p>
          <p className="text-gray-400 text-sm max-w-md">
            Utilisez le bouton « + Ajouter un Terrain Titré » pour publier rapidement les lots de Kounda avec le modèle pré-rempli.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {paginated.map((p) => {
            const isLand = p.type === "terrain" || p.type === "lotti";
            return (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white rounded-2xl border border-gray-200 overflow-hidden hover:shadow-md hover:border-[#d4af37]/50 transition-[border-color,box-shadow] duration-200 group flex flex-col justify-between"
              >
                <div>
                  {/* Image */}
                  <div className="relative h-40 bg-gray-100 overflow-hidden">
                    {p.image ? (
                      <img
                        src={p.image}
                        alt={p.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-slate-100">
                        {isLand ? (
                          <LandPlot className="w-10 h-10 text-[#d4af37]" />
                        ) : (
                          <Building2 className="w-10 h-10 text-gray-300" />
                        )}
                      </div>
                    )}
                    {p.status && (
                      <span
                        className={`absolute top-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded-full border ${STATUS_STYLES[p.status] || "bg-gray-100 text-gray-600 border-gray-200"}`}
                      >
                        {STATUS_LABELS[p.status] ?? p.status}
                      </span>
                    )}
                    {p.tag && (
                      <span className="absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#d4af37] text-[#0a0f1e]">
                        {p.tag}
                      </span>
                    )}
                  </div>

                  {/* Infos */}
                  <div className="p-4">
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="text-[10px] uppercase tracking-wider font-extrabold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {isLand ? "Terrain Viabilisé" : p.type}
                      </span>
                    </div>
                    <p className="text-[#0a0f1e] font-semibold text-sm truncate mb-1">
                      {p.title}
                    </p>
                    <div className="flex items-center gap-1 text-xs text-gray-500 mb-2">
                      <MapPin className="w-3 h-3 flex-shrink-0 text-[#d4af37]" />
                      <span className="truncate">{p.location}</span>
                    </div>
                    <p className="text-[#8c7423] font-black text-base mb-3">
                      {new Intl.NumberFormat("fr-FR").format(p.price)} FCFA
                    </p>
                    <div className="flex items-center gap-3 text-xs text-gray-500 mb-3">
                      {!isLand && p.beds ? (
                        <span className="flex items-center gap-1">
                          <Bed className="w-3 h-3" />
                          {p.beds} ch.
                        </span>
                      ) : null}
                      {!isLand && p.baths ? (
                        <span className="flex items-center gap-1">
                          <Bath className="w-3 h-3" />
                          {p.baths} sdb.
                        </span>
                      ) : null}
                      {p.sqft && (
                        <span className="flex items-center gap-1 font-semibold text-[#0a0f1e]">
                          <Maximize className="w-3 h-3 text-[#d4af37]" />
                          {p.sqft} m²
                        </span>
                      )}
                      {isLand && p.sqft && p.price ? (
                        <span className="text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-semibold">
                          {new Intl.NumberFormat("fr-FR").format(
                            Math.round(p.price / p.sqft),
                          )}{" "}
                          FCFA/m²
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="px-4 pb-4 flex gap-2">
                  <button
                    onClick={() => openEdit(p)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-gray-100 hover:bg-gray-200 text-[#0a0f1e] rounded-lg text-xs font-semibold transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> Modifier
                  </button>
                  {(isAdmin ||
                    userRole === "admin" ||
                    userRole === "superadmin") && (
                    <button
                      onClick={() => handleDelete(p)}
                      disabled={deleteMutation.isPending}
                      title="Supprimer la propriété"
                      className="flex items-center justify-center px-3 py-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* ── Pagination ── */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-8">
          <button
            disabled={page === 0}
            onClick={() => setPage((p) => p - 1)}
            className="p-2 rounded-lg border border-gray-200 hover:border-[#d4af37] text-gray-600 disabled:opacity-40 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm text-gray-600">
            Page {page + 1} / {totalPages}
          </span>
          <button
            disabled={page >= totalPages - 1}
            onClick={() => setPage((p) => p + 1)}
            className="p-2 rounded-lg border border-gray-200 hover:border-[#d4af37] text-gray-600 disabled:opacity-50 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ══════════════════════════ MODAL AJOUT / ÉDITION ASSISTÉE ══════════════════════ */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={closeModal}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              transition={{ type: "spring", damping: 22 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden"
            >
              {/* Header modal */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-[#0a0f1e] to-[#1a2540]">
                <div>
                  <h2 className="text-white font-bold text-lg">
                    {editingProp
                      ? "Modifier la fiche du bien"
                      : "Assistant d'ajout rapide — Terrain ou Propriété"}
                  </h2>
                  <p className="text-xs text-gray-300">
                    Utilisez un modèle pré-configuré ci-dessous pour remplir automatiquement les garanties foncières.
                  </p>
                </div>
                <button
                  onClick={closeModal}
                  className="p-1.5 text-gray-400 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Corps modal */}
              <form
                onSubmit={handleSubmit}
                className="flex-1 overflow-y-auto p-6 space-y-6"
              >
                {/* Bandeau d'aide : Modèles 1-Clic pour l'agent */}
                {!editingProp && (
                  <div className="bg-[#d4af37]/10 border border-[#d4af37]/30 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#8c7423] uppercase tracking-wider mb-2.5">
                      <Sparkles className="w-4 h-4 text-[#d4af37]" />
                      Pré-remplissage rapide pour l'agent (1 clic)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <button
                        type="button"
                        onClick={() => applyPreset("kounda_500")}
                        className="text-left p-2.5 rounded-lg bg-white border border-[#d4af37]/40 hover:border-[#d4af37] hover:shadow-sm transition-all"
                      >
                        <p className="text-xs font-bold text-[#0a0f1e]">
                          Terrain Kounda 500 m²
                        </p>
                        <p className="text-[11px] text-[#8c7423] font-semibold">
                          7 500 000 FCFA • Viabilisé
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset("kounda_800")}
                        className="text-left p-2.5 rounded-lg bg-white border border-[#d4af37]/40 hover:border-[#d4af37] hover:shadow-sm transition-all"
                      >
                        <p className="text-xs font-bold text-[#0a0f1e]">
                          Lot d'Angle Kounda 800 m²
                        </p>
                        <p className="text-[11px] text-[#8c7423] font-semibold">
                          12 000 000 FCFA • Vue Mer
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset("villa_prestige")}
                        className="text-left p-2.5 rounded-lg bg-white border border-gray-200 hover:border-[#d4af37] hover:shadow-sm transition-all"
                      >
                        <p className="text-xs font-bold text-[#0a0f1e]">
                          Villa Clé en Main T4
                        </p>
                        <p className="text-[11px] text-gray-500 font-semibold">
                          85 000 000 FCFA • Kounda
                        </p>
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Type de bien en premier pour adapter l'interface */}
                  <div>
                    <label className="block text-sm text-gray-700 font-bold mb-1.5">
                      Catégorie du bien <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={formData.type}
                      onChange={(e) =>
                        setFormData((f) => ({ ...f, type: e.target.value }))
                      }
                      className="w-full px-4 py-2.5 bg-white border-2 border-[#d4af37]/50 rounded-xl text-sm font-semibold text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                    >
                      <option value="terrain">Terrain Viabilisé & Titré (Lotissement)</option>
                      <option value="villa">Villa Clé en Main</option>
                      <option value="appartement">Appartement / Immeuble de rapport (T2/T3)</option>
                    </select>
                  </div>

                  {/* Statut */}
                  <div>
                    <label className="block text-sm text-gray-700 font-bold mb-1.5">
                      Disponibilité commerciale
                    </label>
                    <select
                      value={formData.status}
                      onChange={(e) =>
                        setFormData((f) => ({ ...f, status: e.target.value }))
                      }
                      className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                    >
                      <option value="disponible">Disponible immédiatement</option>
                      <option value="reserve">Sous option / Réservé</option>
                      <option value="vendu">Vendu</option>
                    </select>
                  </div>

                  {/* Titre */}
                  <div className="md:col-span-2">
                    <label className="block text-sm text-gray-700 font-medium mb-1.5">
                      Titre commercial de l'annonce <span className="text-red-500">*</span>
                    </label>
                    <input
                      required
                      value={formData.title}
                      onChange={(e) =>
                        setFormData((f) => ({ ...f, title: e.target.value }))
                      }
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                      placeholder="Ex: Parcelle Viabilisée 500 m² — Résidences Caraïbes (Kounda)"
                    />
                  </div>

                  {/* Localisation */}
                  <div>
                    <label className="block text-sm text-gray-700 font-medium mb-1.5">
                      Localisation précise <span className="text-red-500">*</span>
                    </label>
                    <input
                      required
                      value={formData.location}
                      onChange={(e) =>
                        setFormData((f) => ({ ...f, location: e.target.value }))
                      }
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                      placeholder="Kounda - Résidences Caraïbes, Pointe-Noire"
                    />
                  </div>

                  {/* Tag */}
                  <div>
                    <label className="block text-sm text-gray-700 font-medium mb-1.5">
                      Badge de réassurance (Tag affiché sur la carte)
                    </label>
                    <input
                      value={formData.tag ?? ""}
                      onChange={(e) =>
                        setFormData((f) => ({ ...f, tag: e.target.value }))
                      }
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                      placeholder="Titre Foncier Garanti • Viabilisé"
                    />
                  </div>

                  {/* Prix */}
                  <div>
                    <label className="block text-sm text-gray-700 font-medium mb-1.5">
                      Prix total en FCFA <span className="text-red-500">*</span>
                    </label>
                    <input
                      required
                      type="number"
                      min="0"
                      step="50000"
                      value={formData.price || ""}
                      onChange={(e) =>
                        setFormData((f) => ({
                          ...f,
                          price: Number(e.target.value),
                        }))
                      }
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                      placeholder="7500000"
                    />
                    {pricePerSqm && (
                      <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                        Soit {new Intl.NumberFormat("fr-FR").format(pricePerSqm)} FCFA / m² (≈{" "}
                        {new Intl.NumberFormat("fr-FR").format(Math.round(formData.price / 655.957))} € au total)
                      </p>
                    )}
                  </div>

                  {/* Surface */}
                  <div>
                    <label className="block text-sm text-gray-700 font-medium mb-1.5">
                      Superficie (m²) <span className="text-red-500">*</span>
                    </label>
                    <input
                      required
                      type="number"
                      min="1"
                      value={formData.sqft ?? ""}
                      onChange={(e) =>
                        setFormData((f) => ({
                          ...f,
                          sqft: e.target.value ? Number(e.target.value) : undefined,
                        }))
                      }
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                      placeholder="500"
                    />
                  </div>

                  {/* Champs spécifiques aux Villas/Appartements uniquement */}
                  {formData.type !== "terrain" && (
                    <>
                      <div>
                        <label className="block text-sm text-gray-700 font-medium mb-1.5">
                          Chambres
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={formData.beds ?? ""}
                          onChange={(e) =>
                            setFormData((f) => ({
                              ...f,
                              beds: e.target.value ? Number(e.target.value) : undefined,
                            }))
                          }
                          className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                          placeholder="3"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-gray-700 font-medium mb-1.5">
                          Salles de bain
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={formData.baths ?? ""}
                          onChange={(e) =>
                            setFormData((f) => ({
                              ...f,
                              baths: e.target.value ? Number(e.target.value) : undefined,
                            }))
                          }
                          className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                          placeholder="2"
                        />
                      </div>
                    </>
                  )}
                </div>

                {/* ── BLOC SPÉCIFIQUE TERRAIN : INFORMATIONS FONCIÈRES & VIABILISATION ── */}
                {formData.type === "terrain" && (
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center gap-2 text-[#0a0f1e] font-bold text-sm border-b border-slate-200 pb-2.5">
                      <ShieldCheck className="w-5 h-5 text-[#d4af37]" />
                      Fiche Technique du Terrain (Réassurance Diaspora)
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-gray-700 font-semibold mb-1">
                          Numéro de Lot / Référence cadastrale
                        </label>
                        <input
                          type="text"
                          value={formData.lotNumber}
                          onChange={(e) =>
                            setFormData((f) => ({ ...f, lotNumber: e.target.value }))
                          }
                          placeholder="Ex: Lot B-142"
                          className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl text-xs text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs text-gray-700 font-semibold mb-1">
                          Îlot / Secteur géographique
                        </label>
                        <input
                          type="text"
                          value={formData.sectorBlock}
                          onChange={(e) =>
                            setFormData((f) => ({ ...f, sectorBlock: e.target.value }))
                          }
                          placeholder="Ex: Zone A - Littoral Kounda"
                          className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl text-xs text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs text-gray-700 font-semibold mb-1">
                          Garantie Juridique & Titre Foncier
                        </label>
                        <select
                          value={formData.landTitleStatus}
                          onChange={(e) =>
                            setFormData((f) => ({
                              ...f,
                              landTitleStatus: e.target.value,
                            }))
                          }
                          className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl text-xs text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                        >
                          <option value="Titre Foncier Mère — Morcellement notarié immédiat">
                            Titre Foncier Mère — Morcellement notarié immédiat
                          </option>
                          <option value="Titre Foncier Individuel disponible">
                            Titre Foncier Individuel disponible
                          </option>
                          <option value="Arrêté de lotissement approuvé + Bornage">
                            Arrêté de lotissement approuvé + Bornage
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs text-gray-700 font-semibold mb-1">
                          Topographie & Nature du sol
                        </label>
                        <input
                          type="text"
                          value={formData.topography}
                          onChange={(e) =>
                            setFormData((f) => ({ ...f, topography: e.target.value }))
                          }
                          placeholder="Ex: Terrain plat hors d'eau, prêt à bâtir"
                          className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl text-xs text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Cases à cocher de viabilisation */}
                    <div>
                      <label className="block text-xs text-gray-700 font-semibold mb-2">
                        Équipements & Garanties inclus (cocher pour afficher sur la fiche client) :
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {VIABILISATION_OPTIONS.map((option) => {
                          const checked = formData.viabilisationChecks.includes(option);
                          return (
                            <button
                              key={option}
                              type="button"
                              onClick={() => toggleViabilisationCheck(option)}
                              className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left text-xs transition-all ${
                                checked
                                  ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold"
                                  : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                              }`}
                            >
                              <CheckSquare
                                className={`w-4 h-4 shrink-0 ${
                                  checked ? "text-emerald-600" : "text-gray-300"
                                }`}
                              />
                              <span className="truncate">{option}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Description */}
                <div>
                  <label className="block text-sm text-gray-700 font-medium mb-1.5">
                    Description détaillée <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    required
                    value={formData.description || ""}
                    onChange={(e) =>
                      setFormData((f) => ({
                        ...f,
                        description: e.target.value,
                      }))
                    }
                    rows={4}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none resize-none"
                    placeholder="Décrivez la situation du lot, la proximité de la route CORAF, les garanties notariales..."
                  />
                </div>

                {/* Caractéristiques additionnelles */}
                <div>
                  <label className="block text-sm text-gray-700 font-medium mb-1.5">
                    Atouts complémentaires (1 par ligne, optionnel)
                  </label>
                  <textarea
                    value={formData.features || ""}
                    onChange={(e) =>
                      setFormData((f) => ({ ...f, features: e.target.value }))
                    }
                    rows={2}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none resize-none"
                    placeholder="Ex: Paiement échelonné possible, Frais de bornage inclus..."
                  />
                </div>

                {/* Gestion des Images */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="block text-sm text-gray-700 font-bold">
                        Photos réelles du terrain / plan de masse / drone
                      </label>
                      <p className="text-[11px] text-gray-400">
                        Privilégiez les vraies photos de bornage, plans de lotissement et vues drone de Kounda.
                      </p>
                    </div>
                    <label className="flex items-center gap-2 px-3 py-2 bg-[#d4af37]/15 hover:bg-[#d4af37]/25 text-[#8c7423] rounded-xl cursor-pointer transition-colors text-xs font-bold">
                      <Plus className="w-3.5 h-3.5" />
                      Téléverser des photos
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleImageUpload}
                        disabled={isUploadingImage}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {isUploadingImage && (
                    <div className="flex items-center gap-2 p-3 bg-blue-50 text-blue-600 rounded-xl border border-blue-100 text-xs">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Téléversement en cours...
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {(formData.images || []).map((img, index) => {
                      const url = img.url;
                      const isMain = formData.image === url;
                      return (
                        <div
                          key={index}
                          className={`group flex flex-col bg-white rounded-xl overflow-hidden border-2 transition-all ${
                            isMain
                              ? "border-[#d4af37] ring-2 ring-[#d4af37]/20"
                              : "border-gray-100 hover:border-[#d4af37]/50"
                          }`}
                        >
                          <div className="relative aspect-video">
                            <img
                              src={url}
                              alt={`Propriété ${index}`}
                              className="w-full h-full object-cover"
                            />

                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-2">
                              <div className="flex justify-between items-start">
                                <button
                                  type="button"
                                  onClick={() => removeImage(index)}
                                  className="p-1.5 bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors shadow-lg"
                                  title="Supprimer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>

                                {!isMain && (
                                  <button
                                    type="button"
                                    onClick={() => setAsMainImage(url)}
                                    className="p-1.5 bg-white/90 hover:bg-white text-[#0a0f1e] rounded-lg transition-colors shadow-lg"
                                    title="Définir comme principale"
                                  >
                                    <Star className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>

                              <div className="flex justify-center gap-2">
                                <button
                                  type="button"
                                  disabled={index === 0}
                                  onClick={() => moveImage(index, "up")}
                                  className="p-1.5 bg-white/90 hover:bg-white text-[#0a0f1e] rounded-lg transition-colors shadow-lg disabled:opacity-50"
                                  title="Reculer"
                                >
                                  <ArrowUp className="w-3.5 h-3.5 rotate-[-90deg]" />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    index === (formData.images?.length || 0) - 1
                                  }
                                  onClick={() => moveImage(index, "down")}
                                  className="p-1.5 bg-white/90 hover:bg-white text-[#0a0f1e] rounded-lg transition-colors shadow-lg disabled:opacity-50"
                                  title="Avancer"
                                >
                                  <ArrowDown className="w-3.5 h-3.5 rotate-[-90deg]" />
                                </button>
                              </div>
                            </div>

                            {isMain && (
                              <div className="absolute top-2 left-2 px-2 py-0.5 bg-[#d4af37] text-[#0a0f1e] text-[8px] font-black uppercase rounded shadow-sm">
                                Principale
                              </div>
                            )}
                          </div>

                          <div className="p-2 border-t border-gray-100">
                            <input
                              type="text"
                              placeholder="Légende (ex: Bornage Lot B-142)"
                              value={img.description}
                              onChange={(e) =>
                                updateImageDescription(index, e.target.value)
                              }
                              className="w-full px-2 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs text-[#0a0f1e] focus:border-[#d4af37] focus:outline-none"
                            />
                          </div>
                        </div>
                      );
                    })}

                    {(!formData.images || formData.images.length === 0) && (
                      <div className="col-span-full py-10 flex flex-col items-center justify-center border-2 border-dashed border-gray-200 rounded-2xl bg-gray-50 text-gray-400">
                        <ImageIcon className="w-8 h-8 mb-2 opacity-20" />
                        <p className="text-xs">Aucune photo téléversée</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-4 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="flex-1 py-3 border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-medium text-sm"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={upsertMutation.isPending}
                    className="flex-1 py-3 bg-gradient-to-r from-[#d4af37] to-[#f4e3b2] text-[#0a0f1e] rounded-xl font-bold hover:shadow-lg hover:shadow-[#d4af37]/30 transition-all disabled:opacity-50 text-sm"
                  >
                    {upsertMutation.isPending ? (
                      <span className="flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" /> Enregistrement…
                      </span>
                    ) : editingProp ? (
                      "Enregistrer les modifications"
                    ) : (
                      "Publier dans le catalogue"
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}