import { Navigate, useLocation } from "react-router";
import { useSupabaseAuth } from "../../hooks/useSupabaseAuth";
import { Loader2 } from "lucide-react";

interface AdminRoleGuardProps {
  children: React.ReactNode;
}

/**
 * Gardien de route pour restreindre l'accès aux administrateurs (admin et superadmin).
 * Les agents sont redirigés vers le tableau de bord d'administration.
 */
export default function AdminRoleGuard({ children }: AdminRoleGuardProps) {
  const { user, userRole, isLoading } = useSupabaseAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-12 h-12 text-[#d4af37] animate-spin" />
      </div>
    );
  }

  // Vérification stricte des rôles administratifs
  const hasAdminAccess = userRole === "admin" || userRole === "superadmin";

  if (!user || !hasAdminAccess) {
    return <Navigate to="/admin/dashboard" state={{ from: location }} replace />;
  }

  return <>{children}</>;
}