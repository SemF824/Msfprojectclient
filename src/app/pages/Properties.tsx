// src/app/pages/Properties.tsx
import { useState } from "react";
import { motion } from "motion/react";
import {
  Building2,
  LandPlot,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  ArrowRight,
} from "lucide-react";
import { Link } from "react-router";
import { PropertyFilter } from "../components/PropertyFilter";
import { FeaturedProperties } from "../components/FeaturedProperties";
import { useCurrency } from "../../context/CurrencyContext";

export default function Properties() {
  const { formatPrice } = useCurrency();
  const [searchFilters, setSearchFilters] = useState({
    type: "all",
    location: "",
    price: "all",
  });

  const handleQuickSegment = (segment: "all" | "terrain" | "villa") => {
    setSearchFilters((prev) => ({
      ...prev,
      type: segment,
    }));
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-gray-50 to-blue-50 pt-28 pb-20">
      <div className="max-w-7xl mx-auto px-6 md:px-8 mb-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center max-w-3xl mx-auto"
        >
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#d4af37]/15 border border-[#d4af37]/30 text-[#8c7423] text-xs font-bold uppercase tracking-wider mb-4">
            <Sparkles className="w-3.5 h-3.5 text-[#d4af37]" />
            Offre Mixte Diaspora • Terrains Titrés & Villas de Prestige
          </div>
          <h1 className="text-4xl md:text-5xl text-[#0a0f1e] font-black mb-4 tracking-tight">
            Catalogue <span className="text-[#d4af37]">Foncier & Immobilier</span>
          </h1>
          <p className="text-base md:text-lg text-gray-600 leading-relaxed">
            Sécurisez une parcelle viabilisée avec Titre Foncier dès{" "}
            <strong className="text-[#0a0f1e]">{formatPrice(7500000)}</strong> à
            Kounda (Pointe-Noire) ou optez pour une résidence clé en main construite
            aux standards internationaux.
          </p>
        </motion.div>

        {/* Sélecteur rapide de segment (Focus Produit Mixte) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
          <button
            type="button"
            onClick={() => handleQuickSegment("all")}
            className={`p-4 rounded-2xl border-2 text-left transition-all flex items-start gap-3.5 ${
              searchFilters.type === "all"
                ? "bg-[#0a0f1e] text-white border-[#d4af37] shadow-lg"
                : "bg-white text-[#0a0f1e] border-gray-200 hover:border-[#d4af37]/60"
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/20 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5 text-[#d4af37]" />
            </div>
            <div>
              <p className="font-bold text-sm">Catalogue Complet (Mixte)</p>
              <p
                className={`text-xs mt-0.5 ${
                  searchFilters.type === "all" ? "text-gray-300" : "text-gray-500"
                }`}
              >
                Parcelles titrées Kounda + Villas Tchikobo & Caraïbes
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleQuickSegment("terrain")}
            className={`p-4 rounded-2xl border-2 text-left transition-all flex items-start gap-3.5 ${
              searchFilters.type === "terrain"
                ? "bg-[#0a0f1e] text-white border-[#d4af37] shadow-lg"
                : "bg-white text-[#0a0f1e] border-gray-200 hover:border-[#d4af37]/60"
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center shrink-0">
              <LandPlot className="w-5 h-5 text-emerald-500" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="font-bold text-sm">Terrains Viabilisés Titrés</p>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400">
                  Dès {formatPrice(7500000)}
                </span>
              </div>
              <p
                className={`text-xs mt-0.5 ${
                  searchFilters.type === "terrain" ? "text-gray-300" : "text-gray-500"
                }`}
              >
                Lots 400 à 800 m² bornés • Route CORAF • Acte notarié
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleQuickSegment("villa")}
            className={`p-4 rounded-2xl border-2 text-left transition-all flex items-start gap-3.5 ${
              searchFilters.type === "villa"
                ? "bg-[#0a0f1e] text-white border-[#d4af37] shadow-lg"
                : "bg-white text-[#0a0f1e] border-gray-200 hover:border-[#d4af37]/60"
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/20 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#d4af37]" />
            </div>
            <div>
              <p className="font-bold text-sm">Villas & Investissement Locatif</p>
              <p
                className={`text-xs mt-0.5 ${
                  searchFilters.type === "villa" ? "text-gray-300" : "text-gray-500"
                }`}
              >
                Résidences haut standing & logements à fort rendement
              </p>
            </div>
          </button>
        </div>

        {/* Bandeau de garanties foncières Kounda */}
        <div className="mt-6 bg-white rounded-2xl border border-[#d4af37]/30 p-4 sm:p-5 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-[#0a0f1e]">
            <span className="flex items-center gap-1.5 font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              <CheckCircle2 className="w-4 h-4" /> Titre Foncier Mère Vérifiable
            </span>
            <span className="flex items-center gap-1.5 font-medium text-gray-700">
              <CheckCircle2 className="w-4 h-4 text-[#d4af37]" /> Visite sur place autorisée pour vos proches
            </span>
            <span className="flex items-center gap-1.5 font-medium text-gray-700">
              <CheckCircle2 className="w-4 h-4 text-[#d4af37]" /> Transaction 100% par-devant Notaire
            </span>
          </div>
          <Link
            to="/client/loan"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8c7423] hover:text-[#0a0f1e] transition-colors shrink-0"
          >
            Simuler la rentabilité d'un terrain + construction
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 md:px-8 mb-8">
        <div className="bg-white p-2 rounded-2xl shadow-sm border border-gray-200">
          <PropertyFilter onSearch={setSearchFilters} />
        </div>
      </div>

      <div className="py-8 bg-transparent">
        <FeaturedProperties filters={searchFilters} />
      </div>
    </div>
  );
}