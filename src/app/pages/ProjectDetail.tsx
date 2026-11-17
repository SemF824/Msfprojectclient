// src/app/pages/ProjectDetail.tsx
import { useParams, Link } from "react-router";
import { motion } from "motion/react";
import {
  ArrowLeft,
  MapPin,
  Calendar,
  Building2,
  Users,
  CheckCircle2,
  Home,
  ShoppingBag,
  GraduationCap,
  Activity,
  Church,
  Palmtree,
  Briefcase,
  Download,
  ShieldCheck,
  LandPlot,
  Compass,
  UserCheck,
  Radio,
} from "lucide-react";
import { useSEO } from "../../hooks/useSEO";

const KOUNDA_TELEMETRY = [
  {
    label: "Immatriculation Titre Foncier Mère & Purge Coutumière (600 ha)",
    percent: 100,
    status: "Certifié & Acté",
    detail: "Propriété juridique intégrale détenue par MSF Congo, vérifiable en étude notariale.",
  },
  {
    label: "Plan de Lotissement & Bornage Contradictoire — Tranche Prioritaire Diaspora",
    percent: 100,
    status: "Lots Bornés",
    detail: "Piquets béton implantés, numérotation cadastrale parcelles 400 m², 500 m² et 800 m².",
  },
  {
    label: "Ouverture & Terrassement des Voiries Primaires (Accès Route Côtière CORAF)",
    percent: 85,
    status: "En phase active",
    detail: "Liaison directe à 15 minutes du centre-ville de Pointe-Noire.",
  },
  {
    label: "Déploiement Réseaux Eau (SNDE), Électricité (E2C) & Drainage Pluvial",
    percent: 65,
    status: "Déploiement par îlots",
    detail: "Viabilisation progressive synchronisée avec la livraison des premiers lots résidentiels.",
  },
];

const KOUNDA_FIELD_LOGS = [
  {
    date: "Campagne Actuelle (2026)",
    badge: "Tranche Diaspora Ouverte",
    title: "Commercialisation des lots viabilisés dès 7 500 000 FCFA & Délégation Visite Proche",
    description:
      "Ouverture du quota de parcelles titrées réservées à la diaspora congolaise avec protocole d'inspection sur site par un proche mandaté à Pointe-Noire.",
  },
  {
    date: "Relevé Géomètre & Drone",
    badge: "Validation Cadastrale",
    title: "implantation des bornes physiques et piquetage de la Zone A (Littoral Kounda)",
    description:
      "Identification individuelle de chaque lot sur le plan de masse officiel permettant la réservation à distance sans risque de chevauchement.",
  },
  {
    date: "Travaux d'Infrastructures",
    badge: "Génie Civil",
    title: "Connexion au corridor côtier CORAF et calibrage des artères principales",
    description:
      "Sécurisation des accès routiers toutes saisons reliant le site de Kounda au centre d'affaires de Pointe-Noire en 15 minutes.",
  },
];

const projectsData = {
  tchikobo: {
    id: 1,
    name: "Lotissement ROC de Tchikobo",
    location: "Pointe-Noire",
    tagline: "300+ Logements Haut Standing Livrés (Preuve par l'exemple)",
    status: "Achevé & Habité",
    statusColor: "emerald",
    hero: "https://images.unsplash.com/photo-1613490493576-7fde63acd811?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxtb2Rlcm4lMjByZXNpZGVudGlhbCUyMGRldmVsb3BtZW50fGVufDF8fHx8MTc3NjI3MTEwNHww&ixlib=rb-4.1.0&q=80&w=1080",
    description:
      "La société MAISONS SANS FRONTIÈRES CONGO (MSF Congo), en apportant une solution durable aux défis d'infrastructure et d'assainissement urbain dans le bassin de TCHIKOBO à Pointe-Noire, a livré un quartier résidentiel et tertiaire complet qui constitue aujourd'hui la référence absolue du promoteur.",
    intro:
      "Cet ensemble cohérent regroupe une zone d'activités tertiaires et plus de 300 résidences de grand standing déjà habitées au cœur de Pointe-Noire.",
    quote:
      "Ce qui fut jadis une grande vasière est aujourd'hui un quartier moderne. Tchikobo est la preuve concrète de la capacité d'exécution de MSF Congo.",
    stats: [
      { label: "Logements Livrés", value: "300+", icon: Home },
      { label: "Immeubles", value: "16", icon: Building2 },
      { label: "Étages", value: "8+", icon: Building2 },
      { label: "Résidents", value: "1 200+", icon: Users },
    ],
    features: [
      {
        title: "Zone Résidentielle Livrée",
        description:
          "Plus de 300 logements de grand standing déjà construits, titrés et habités dans un cadre sécurisé.",
        icon: Home,
      },
      {
        title: "Zone Tertiaire Active",
        description:
          "16 grands immeubles comprenant bureaux, commerces, banques, hôtels et logements collectifs.",
        icon: Building2,
      },
      {
        title: "Infrastructure Pérenne",
        description:
          "Voiries bitumées, réseaux d'eau et d'électricité assurant une parfaite distribution sur l'ensemble du complexe.",
        icon: CheckCircle2,
      },
    ],
    timeline: [
      { year: "Phase 1", event: "Assainissement intégral du bassin de Tchikobo" },
      { year: "Phase 2", event: "Construction et livraison de plus de 300 logements" },
      { year: "Aujourd'hui", event: "Quartier de référence achevé, habité et valorisé" },
    ],
  },
  antonetti: {
    id: 2,
    name: "Rond-point d'Antonetti",
    location: "Place Antonetti, Pointe-Noire",
    tagline: "Ouvrage d'Infrastructures Publiques Offert à la Ville",
    status: "Achevé",
    statusColor: "emerald",
    hero: "https://images.unsplash.com/photo-1774281178828-25e0b401bbee?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxyb3VuZGFib3V0JTIwdHJhZmZpYyUyMGNpcmNsZSUyMG1vZGVybiUyMHVyYmFufGVufDF8fHx8MTc3NjI4NjA5MXww&ixlib=rb-4.1.0&q=80&w=1080",
    description:
      "Ouvrage majeur de génie civil réalisé par MSF Congo à Pointe-Noire. L'ouverture de l'avenue principale reliant l'avenue du Général De Gaulle à l'avenue de Loango, en traversant le Lotissement ROC de Tchikobo, témoigne de la solidité technique et financière de Maisons Sans Frontières.",
    intro:
      "La modernisation et le désenclavement urbain de Pointe-Noire portés par un acteur privé engagé depuis 2001.",
    quote:
      "Un ouvrage d'importance stratégique pour la ville et son agglomération, conçu pour assurer la continuité urbaine des aménagements futurs.",
    stats: [
      { label: "Maître d'Ouvrage", value: "MSF Congo", icon: Building2 },
      { label: "Statut", value: "Opérationnel", icon: CheckCircle2 },
      { label: "Financement", value: "100% MSF", icon: ShieldCheck },
      { label: "Vocation", value: "Intérêt Public", icon: Users },
    ],
    features: [
      {
        title: "Don à la Municipalité",
        description:
          "Entièrement financé par les fonds propres de MSF Congo et offert à la ville de Pointe-Noire.",
        icon: CheckCircle2,
      },
      {
        title: "Continuité Urbaine",
        description:
          "Jonction structurante entre l'avenue du Général De Gaulle et l'avenue de Loango.",
        icon: Building2,
      },
      {
        title: "Savoir-Faire Génie Civil",
        description:
          "Démonstration de la maîtrise des grands travaux de voirie et réseaux divers (VRD) par MSF.",
        icon: Home,
      },
    ],
    timeline: [
      {
        year: "Lancement",
        event: "Pose de la première pierre en présence des autorités municipales de Pointe-Noire",
      },
      { year: "Exécution", event: "Travaux lourds de voirie, drainage et aménagement urbain" },
      { year: "Livraison", event: "Mise en service officielle et rétrocession à la ville" },
    ],
  },
  caraibes: {
    id: 3,
    name: "Les Résidences Caraïbes (Kounda)",
    location: "Kounda — Littoral Nord, Pointe-Noire",
    tagline: "Parcelles Viabilisées Titrées dès 7,5M FCFA & Villas Clé en Main",
    status: "Commercialisation 2026 Ouverte",
    statusColor: "blue",
    hero: "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxjb2FzdGFsJTIwdXJiYW4lMjBkZXZlbG9wbWVudHxlbnwxfHx8fDE3NzYyNzExMDR8MA&ixlib=rb-4.1.0&q=80&w=1080",
    description:
      "Au cœur de la nouvelle extension balnéaire de Kounda, le programme « Résidences Caraïbes » s'inscrit dans le schéma directeur officiel de Pointe-Noire. Situé à seulement 15 minutes du centre-ville par la nouvelle route côtière CORAF, ce domaine titré de 600 hectares surplombe la baie et le port de Pointe-Noire.",
    intro:
      "Conçu pour offrir à la diaspora congolaise et aux investisseurs internationaux un accès sécurisé au foncier titré : acquérez votre terrain viabilisé borné (dès 7 500 000 FCFA / ~11 400 €) ou confiez à MSF la construction clé en main de votre logement locatif T2/T3 ou villa de prestige.",
    quote:
      "Chaque acquéreur bénéficie de la sécurité du Titre Foncier Mère MSF Congo, d'une transaction par-devant notaire et de la possibilité de mandater un proche à Pointe-Noire pour inspecter son lot avant tout engagement.",
    stats: [
      { label: "Domaine Titré", value: "600 ha", icon: LandPlot },
      { label: "Terrain Viabilisé", value: "Dès 7,5M", icon: ShieldCheck },
      { label: "Accès Centre-Ville", value: "15 min", icon: MapPin },
      { label: "Potentiel Global", value: "3 000 lots", icon: Building2 },
    ],
    features: [
      {
        title: "Sécurité Juridique & Titre Foncier",
        description:
          "Titre Foncier Mère détenu par MSF Congo, arrêté de lotissement approuvé et cession par acte authentique notarié.",
        icon: ShieldCheck,
      },
      {
        title: "Route Côtière CORAF (15 min)",
        description:
          "Liaison directe et rapide avec le centre-ville de Pointe-Noire le long du littoral atlantique.",
        icon: MapPin,
      },
      {
        title: "Viabilisation & Bornage Physique",
        description:
          "Parcelles bornées avec piquets béton, voiries terrassées, réseaux d'eau (SNDE) et d'électricité (E2C).",
        icon: CheckCircle2,
      },
      {
        title: "Pôle Urbain Complet & Vue Mer",
        description:
          "Zone résidentielle couplée à un pôle tertiaire (commerces, santé, écoles, loisirs) avec vue dégagée sur la baie.",
        icon: Palmtree,
      },
    ],
    timeline: [
      {
        year: "Phase 1 — Complétée",
        event: "Sécurisation du Titre Foncier Mère (600 ha), études topographiques et approbation du plan directeur",
      },
      {
        year: "Phase 2 — Complétée",
        event: "Ouverture des axes routiers primaires (connexion CORAF) et bornage contradictoire de la Tranche 1",
      },
      {
        year: "2026 — En cours",
        event: "Commercialisation de la Tranche Prioritaire Diaspora (Terrains viabilisés dès 7,5M FCFA & constructions T2/T3/Villas)",
      },
      {
        year: "2026 - 2027",
        event: "Livraison échelonnée des lots viabilisés, raccordements réseaux et suivi de chantier mensuel par drone",
      },
    ],
  },
  bime: {
    id: 4,
    name: "Complexe Résidentiel ROC BIMÉ",
    location: "Mont Barnier, Brazzaville",
    tagline: "1 200 Logements & Parcelles dans la Capitale",
    status: "En Développement",
    statusColor: "blue",
    hero: "https://images.unsplash.com/photo-1582407947304-fd86f028f716?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxtb2Rlcm4lMjBhcGFydG1lbnQlMjBjb21wbGV4fGVufDF8fHx8MTc3NjI3MTEwNHww&ixlib=rb-4.1.0&q=80&w=1080",
    description:
      "À Brazzaville, le complexe résidentiel « ROC-BIMÉ » déploie un programme d'envergure de 1 200 logements situé dans la banlieue nord (Mont-Barnier), à 15 minutes du centre-ville, sur un domaine maîtrisé de 150 hectares.",
    intro:
      "Un programme stratégique conçu pour répondre à la forte demande locative et résidentielle de Brazzaville avec les standards d'ingénierie de MSF Congo.",
    quote:
      "Le complexe ROC BIMÉ accompagne l'expansion urbaine moderne de Brazzaville en offrant un cadre de vie structuré, viabilisé et sécurisé.",
    stats: [
      { label: "Superficie", value: "150 ha", icon: Home },
      { label: "Logements", value: "1 200", icon: Building2 },
      { label: "Trajet Centre", value: "15 min", icon: MapPin },
      { label: "Familles", value: "5 000+", icon: Users },
    ],
    features: [
      {
        title: "Voiries & Réseaux",
        description:
          "Voiries structurées, réseaux d'eau et d'électricité dimensionnés pour l'ensemble du domaine.",
        icon: CheckCircle2,
      },
      {
        title: "Zone Commune Complète",
        description:
          "Supermarchés, commerces, écoles, centres de santé, pharmacies et business center intégrés.",
        icon: ShoppingBag,
      },
      {
        title: "Espaces Verts Aménagés",
        description:
          "Jardins publics, allées piétonnes et espaces de loisirs pour la qualité de vie des résidents.",
        icon: Palmtree,
      },
      {
        title: "Typologies Variées",
        description:
          "Parcelles viabilisées, logements économiques T2/T3 et villas familiales de standing.",
        icon: Home,
      },
    ],
    amenities: [
      { name: "Supermarchés", icon: ShoppingBag },
      { name: "Restaurants", icon: ShoppingBag },
      { name: "Écoles", icon: GraduationCap },
      { name: "Centres de Santé", icon: Activity },
      { name: "Pharmacies", icon: Activity },
      { name: "Bibliothèques", icon: GraduationCap },
      { name: "Centres de Cultes", icon: Church },
      { name: "Centres de Loisirs", icon: Palmtree },
      { name: "Business Center", icon: Briefcase },
      { name: "Parc Paysager", icon: Palmtree },
      { name: "Jardins Publics", icon: Palmtree },
      { name: "Zones Piétonnes", icon: Home },
    ],
    timeline: [
      { year: "Étape 1", event: "Maîtrise foncière des 150 hectares à Mont-Barnier" },
      { year: "Étape 2", event: "Études d'urbanisme et tracé des voiries primaires" },
      { year: "En cours", event: "Développement progressif par tranches résidentielles" },
    ],
  },
  oyo: {
    id: 5,
    name: "Projet DNS d'Oyo",
    location: "Oyo, Département de la Cuvette",
    tagline: "Pôle Résidentiel & Commercial Régional (30 ha)",
    status: "Développement Régional",
    statusColor: "amber",
    hero: "https://images.unsplash.com/photo-1771457362598-69d9dd69404b?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxyZXNpZGVudGlhbCUyMGRldmVsb3BtZW50JTIwYWZyaWNhJTIwaG91c2VzfGVufDF8fHx8MTc3NjI4NjA5M3ww&ixlib=rb-4.1.0&q=80&w=1080",
    description:
      "Le programme DNS d'Oyo s'étend sur 30 hectares au nord du Congo pour accueillir environ 300 résidences modernes ainsi qu'un pôle commercial structurant.",
    intro:
      "L'engagement de MSF Congo pour un aménagement équilibré du territoire national à travers des infrastructures durables.",
    quote:
      "Apporter la sécurité foncière et la qualité de construction MSF au cœur des pôles économiques régionaux du Congo.",
    stats: [
      { label: "Superficie", value: "30 ha", icon: Home },
      { label: "Logements", value: "300", icon: Building2 },
      { label: "Zones", value: "2", icon: MapPin },
      { label: "Impact", value: "Régional", icon: Users },
    ],
    features: [
      {
        title: "Zone Tertiaire",
        description:
          "Espace commercial dédié aux services, banques et commerces de proximité.",
        icon: ShoppingBag,
      },
      {
        title: "Zone Résidentielle",
        description:
          "300 résidences conçues selon les normes techniques de MSF Congo.",
        icon: Home,
      },
      {
        title: "Rayonnement Régional",
        description:
          "Implantation stratégique accompagnant le dynamisme économique d'Oyo.",
        icon: MapPin,
      },
    ],
    timeline: [
      { year: "Phase 1", event: "Acquisition foncière et études architecturales (30 ha)" },
      { year: "Perspective", event: "Aménagement progressif des îlots résidentiels et commerciaux" },
    ],
  },
};

export default function ProjectDetail() {
  const { slug } = useParams();
  const project = slug ? projectsData[slug as keyof typeof projectsData] : null;
  const isCaraibes = slug === "caraibes";

  useSEO({
    title: project ? `Projet ${project.name}` : "Projet Immobilier",
    description: project
      ? project.description.substring(0, 150) + "..."
      : "Découvrez les détails de notre projet immobilier MSF Congo.",
  });

  if (!project) {
    return (
      <div className="min-h-screen bg-[#0a0f1e] flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-4xl text-white mb-4">Projet non trouvé</h1>
          <Link to="/" className="text-[#d4af37] hover:underline">
            Retour à l'accueil
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0f1e]">
      {/* Hero Section */}
      <section className="relative h-[65vh] min-h-[540px]">
        <img
          src={project.hero}
          alt={project.name}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f1e] via-[#0a0f1e]/60 to-transparent" />

        <div className="absolute inset-0 flex items-end">
          <div className="container mx-auto px-6 pb-16">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-white/80 hover:text-white mb-6 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
              <span>Retour aux projets</span>
            </Link>

            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              <div
                className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full backdrop-blur-md border mb-4 text-xs sm:text-sm font-bold ${
                  project.statusColor === "emerald"
                    ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-300"
                    : project.statusColor === "blue"
                      ? "bg-blue-500/20 border-blue-400/50 text-blue-300"
                      : "bg-amber-500/20 border-amber-400/50 text-amber-300"
                }`}
              >
                {project.status}
              </div>

              <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold text-white mb-3">
                {project.name}
              </h1>

              <div className="flex items-center gap-2 text-gray-300 mb-3">
                <MapPin className="w-5 h-5 text-[#d4af37]" />
                <span className="text-base sm:text-xl">{project.location}</span>
              </div>

              <p className="text-lg sm:text-2xl text-[#d4af37] font-semibold mb-6">
                {project.tagline}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="/brochure-caraibes.pdf"
                  download="Brochure_Residences_Caraibes_MSF.pdf"
                  className="inline-flex items-center gap-2.5 px-6 py-3 bg-[#d4af37] text-[#0a0f1e] rounded-xl font-bold hover:shadow-lg hover:shadow-[#d4af37]/30 transition-all text-sm"
                >
                  <Download className="w-4 h-4" />
                  Télécharger la Brochure Officielle
                </a>

                {isCaraibes && (
                  <Link
                    to="/client/appointments"
                    className="inline-flex items-center gap-2.5 px-6 py-3 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-xl font-bold transition-all text-sm"
                  >
                    <UserCheck className="w-4 h-4 text-[#d4af37]" />
                    Mandater un proche pour visiter Kounda
                  </Link>
                )}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="py-12 bg-gradient-to-b from-[#11192b] to-[#0a0f1e] border-b border-white/10">
        <div className="container mx-auto px-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {project.stats.map((stat, index) => {
              const Icon = stat.icon;
              return (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.1 }}
                  className="text-center"
                >
                  <div className="w-12 h-12 bg-[#d4af37]/10 rounded-xl flex items-center justify-center mx-auto mb-3">
                    <Icon className="w-6 h-6 text-[#d4af37]" />
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold text-white mb-1">
                    {stat.value}
                  </div>
                  <div className="text-xs sm:text-sm text-gray-400">
                    {stat.label}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ══════════════════ MODULE TÉLÉMÉTRIQUE & SUIVI CHANTIER KOUNDA (MANQUE N°5) ══════════════════ */}
      {isCaraibes && (
        <section className="py-16 bg-[#0d1428] border-b border-white/10">
          <div className="container mx-auto px-6 max-w-6xl">
            <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-4">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold mb-3">
                  <Radio className="w-3.5 h-3.5 animate-pulse" />
                  Suivi Télémétrique & Bornage Terrain • Kounda
                </div>
                <h2 className="text-2xl sm:text-4xl font-bold text-white">
                  État d'Avancement Réel <span className="text-[#d4af37]">& Garanties Foncières</span>
                </h2>
              </div>
              <Link
                to="/client/documents"
                className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#d4af37] hover:underline"
              >
                <ShieldCheck className="w-4 h-4" />
                Consulter le Dossier Juridique & Titre Foncier Mère →
              </Link>
            </div>

            {/* Jauges de progression technique */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
              {KOUNDA_TELEMETRY.map((item, idx) => (
                <div
                  key={idx}
                  className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-sm font-bold text-white leading-snug">
                      {item.label}
                    </span>
                    <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-[#d4af37]/20 text-[#f4e3b2] shrink-0">
                      {item.percent}% • {item.status}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#d4af37] to-emerald-400 rounded-full transition-all duration-700"
                      style={{ width: `${item.percent}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-400">{item.detail}</p>
                </div>
              ))}
            </div>

            {/* Journal de bord terrain & drone */}
            <div className="bg-white/5 border border-[#d4af37]/25 rounded-2xl p-6 sm:p-8">
              <div className="flex items-center gap-2 text-[#d4af37] font-bold text-sm uppercase tracking-wider mb-6">
                <Compass className="w-5 h-5" />
                Journal d'Exécution Terrain & Rapports Géomètre
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {KOUNDA_FIELD_LOGS.map((log, index) => (
                  <div
                    key={index}
                    className="bg-[#0a0f1e]/80 border border-white/10 rounded-xl p-5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-xs text-gray-400 font-semibold">
                          {log.date}
                        </span>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#d4af37]/20 text-[#d4af37]">
                          {log.badge}
                        </span>
                      </div>
                      <h3 className="text-white font-bold text-sm sm:text-base mb-2">
                        {log.title}
                      </h3>
                      <p className="text-xs text-gray-400 leading-relaxed">
                        {log.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Description */}
      <section className="py-20">
        <div className="container mx-auto px-6 max-w-4xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="space-y-6"
          >
            <h2 className="text-3xl font-bold text-white mb-6">
              Présentation & Vision Stratégique
            </h2>
            <p className="text-lg text-gray-300 leading-relaxed">
              {project.description}
            </p>
            <p className="text-lg text-gray-300 leading-relaxed">
              {project.intro}
            </p>

            <div className="bg-white/5 border-l-4 border-[#d4af37] p-6 rounded-r-xl my-8">
              <p className="text-lg text-gray-200 italic leading-relaxed">
                "{project.quote}"
              </p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 bg-gradient-to-b from-[#11192b] to-[#0a0f1e]">
        <div className="container mx-auto px-6">
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-3xl font-bold text-white mb-12 text-center"
          >
            Piliers & Garanties du Programme
          </motion.h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
            {project.features.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.1 }}
                  className="bg-white/5 rounded-2xl border border-white/10 p-6 hover:border-[#d4af37]/40 transition-all"
                >
                  <div className="w-12 h-12 bg-[#d4af37]/10 rounded-xl flex items-center justify-center mb-4">
                    <Icon className="w-6 h-6 text-[#d4af37]" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2">
                    {feature.title}
                  </h3>
                  <p className="text-sm text-gray-400 leading-relaxed">
                    {feature.description}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Amenities for BIME */}
      {project.id === 4 && "amenities" in project && (
        <section className="py-20 bg-[#0a0f1e]">
          <div className="container mx-auto px-6">
            <motion.h2
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="text-3xl font-bold text-white mb-12 text-center"
            >
              Commodités & Services
            </motion.h2>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 max-w-5xl mx-auto">
              {project.amenities.map((amenity, index) => {
                const Icon = amenity.icon;
                return (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, scale: 0.9 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    transition={{ delay: index * 0.05 }}
                    className="flex items-center gap-3 p-4 bg-white/5 rounded-xl border border-white/10 hover:border-[#d4af37]/50 transition-all"
                  >
                    <Icon className="w-5 h-5 text-[#d4af37]" />
                    <span className="text-sm text-gray-300">
                      {amenity.name}
                    </span>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Timeline */}
      <section className="py-20 bg-gradient-to-b from-[#11192b] to-[#0a0f1e]">
        <div className="container mx-auto px-6">
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-3xl font-bold text-white mb-12 text-center"
          >
            Phasage & Feuille de Route Opérationnelle
          </motion.h2>

          <div className="max-w-3xl mx-auto">
            {project.timeline.map((item, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1 }}
                className="flex gap-6 mb-8 last:mb-0"
              >
                <div className="flex flex-col items-center">
                  <div className="w-12 h-12 bg-gradient-to-br from-[#d4af37] to-[#f4e3b2] rounded-full flex items-center justify-center text-[#0a0f1e] font-bold flex-shrink-0">
                    <Calendar className="w-6 h-6" />
                  </div>
                  {index !== project.timeline.length - 1 && (
                    <div className="w-0.5 h-full bg-gradient-to-b from-[#d4af37] to-transparent mt-2" />
                  )}
                </div>
                <div className="pb-8">
                  <div className="text-lg font-bold text-[#d4af37] mb-1">
                    {item.year}
                  </div>
                  <div className="text-gray-300">{item.event}</div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-[#0a0f1e] to-[#1e3a5f]">
        <div className="container mx-auto px-6 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
              Réservez votre lot titré ou planifiez une inspection terrain
            </h2>
            <p className="text-lg text-gray-300 mb-8 max-w-2xl mx-auto">
              Sélectionnez une parcelle dès 7 500 000 FCFA, simulez votre rentabilité locative ou mandatez un proche à Pointe-Noire pour visiter le site.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                to="/properties"
                className="px-8 py-4 bg-gradient-to-r from-[#d4af37] to-[#f4e3b2] text-[#0a0f1e] rounded-xl font-bold hover:shadow-2xl hover:shadow-[#d4af37]/40 transition-all"
              >
                Voir les Terrains & Villas Disponibles
              </Link>

              <Link
                to="/client/appointments"
                className="px-8 py-4 bg-white/10 backdrop-blur-md text-white border border-white/20 rounded-xl font-bold hover:bg-white/20 transition-all flex items-center gap-2"
              >
                <UserCheck className="w-5 h-5 text-[#d4af37]" />
                Déléguer la visite à un proche
              </Link>

              <a
                href="/brochure-caraibes.pdf"
                download="Brochure_Residences_Caraibes_MSF.pdf"
                className="px-8 py-4 bg-transparent text-[#d4af37] border border-[#d4af37]/40 rounded-xl font-semibold hover:bg-[#d4af37]/10 transition-all flex items-center gap-2"
              >
                <Download className="w-5 h-5" />
                Télécharger le PDF
              </a>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  );
}