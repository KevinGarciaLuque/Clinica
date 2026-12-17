import { createContext, useContext, useState, useEffect } from "react";
import api from "../api/api";
import { limpiarClinicaActiva } from "../utils/clinicaActiva";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  });

  // Módulos activos de la clínica (se cargan tras login o al montar con token)
  const [modulos, setModulos] = useState(() => {
    const raw = localStorage.getItem("modulos");
    return raw ? JSON.parse(raw) : [];
  });

  // Info de licencia de la clínica
  const [licenciaInfo, setLicenciaInfo] = useState(() => {
    const raw = localStorage.getItem("licencia_info");
    return raw ? JSON.parse(raw) : null;
  });

  // Si la clínica tiene al menos un RECEPCIONISTA activo (activa/desactiva el
  // flujo de "enviar a recepción" en consulta sin necesidad de configuración manual)
  const [tieneRecepcionista, setTieneRecepcionista] = useState(() => {
    const raw = localStorage.getItem("tiene_recepcionista");
    return raw ? JSON.parse(raw) : false;
  });

  // Preferencia de la clínica: mostrar "Dr./Dra." + especialidad junto al nombre
  // del médico. Default true (comportamiento histórico) hasta que el servidor diga lo contrario.
  // Identidad de la clínica (nombre y especialidad) para mostrarla a la vista
  const [clinicaInfo, setClinicaInfo] = useState(() => {
    try { const raw = localStorage.getItem("clinica_info"); return raw ? JSON.parse(raw) : null; } catch { return null; }
  });
  const [tituloMedico, setTituloMedico] = useState(() => {
    const raw = localStorage.getItem("titulo_medico");
    return raw ? JSON.parse(raw) : true;
  });

  const isAuth = !!user;

  /** Carga (o recarga) los módulos del usuario autenticado */
  const cargarModulos = async () => {
    try {
      const res = await api.get("/clinicas/modulos");
      const lista = res.data.data || [];
      localStorage.setItem("modulos", JSON.stringify(lista));
      setModulos(lista);
      return lista;
    } catch {
      return [];
    }
  };

  /** Consulta si la clínica tiene un recepcionista activo */
  const cargarTieneRecepcionista = async () => {
    try {
      const res = await api.get("/clinicas/tiene-recepcionista");
      const valor = !!res.data.data;
      localStorage.setItem("tiene_recepcionista", JSON.stringify(valor));
      setTieneRecepcionista(valor);
      return valor;
    } catch {
      return false;
    }
  };

  /** Carga las preferencias de presentación de la clínica */
  const cargarPreferenciasClinica = async () => {
    try {
      const res = await api.get("/clinicas/preferencias");
      const valor = res.data?.data?.titulo_medico !== 0;
      localStorage.setItem("titulo_medico", JSON.stringify(valor));
      setTituloMedico(valor);
      const info = res.data?.data?.clinica || null;
      if (info) localStorage.setItem("clinica_info", JSON.stringify(info)); else localStorage.removeItem("clinica_info");
      setClinicaInfo(info);
      return valor;
    } catch {
      return true;
    }
  };

  // Si hay token al montar (refresh de página), siempre recargar módulos del servidor
  // para que cambios en BD (nuevos módulos asignados) se reflejen sin necesidad de re-login
  useEffect(() => {
    if (user) {
      cargarModulos();
      cargarTieneRecepcionista();
      cargarPreferenciasClinica();
      // El administrador puede cambiar el acceso de recepción con la sesión abierta
      if (user.tipo === "RECEPCIONISTA") {
        api.get("/auth/me")
          .then((r) => updateUser({ acceso_limitado: !!r.data.data?.acceso_limitado }))
          .catch(() => {});
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async (email, password) => {
    const res = await api.post("/auth/login", { email, password });

    // El usuario tiene 2FA activado: aún no hay sesión — falta el código
    // enviado a su correo (ver verificar2FA). Se devuelve el pre_token para
    // que el segundo paso del login lo complete.
    if (res.data.requiere_2fa) {
      return { requiere_2fa: true, pre_token: res.data.pre_token, email: res.data.email };
    }

    const { token, usuario, licencia_info } = res.data;

    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(usuario));
    if (licencia_info) {
      localStorage.setItem("licencia_info", JSON.stringify(licencia_info));
    }
    setUser(usuario);
    setLicenciaInfo(licencia_info || null);

    // Cargar módulos inmediatamente tras login
    await cargarModulos();
    await cargarTieneRecepcionista();
    await cargarPreferenciasClinica();

    return usuario;
  };

  /** Segundo paso del login cuando el usuario tiene 2FA activado */
  const verificar2FA = async (preToken, codigo) => {
    const res = await api.post("/auth/login/verificar-2fa", { pre_token: preToken, codigo });
    const { token, usuario, licencia_info } = res.data;

    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(usuario));
    if (licencia_info) {
      localStorage.setItem("licencia_info", JSON.stringify(licencia_info));
    }
    setUser(usuario);
    setLicenciaInfo(licencia_info || null);

    await cargarModulos();
    await cargarTieneRecepcionista();
    await cargarPreferenciasClinica();

    return usuario;
  };

  const loginConGoogle = async (idToken) => {
    const res = await api.post("/auth/google-login", { id_token: idToken });
    const { token, usuario, licencia_info } = res.data;

    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(usuario));
    if (licencia_info) {
      localStorage.setItem("licencia_info", JSON.stringify(licencia_info));
    }
    setUser(usuario);
    setLicenciaInfo(licencia_info || null);

    await cargarModulos();
    await cargarTieneRecepcionista();
    await cargarPreferenciasClinica();

    return usuario;
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("modulos");
    localStorage.removeItem("licencia_info");
    localStorage.removeItem("tiene_recepcionista");
    localStorage.removeItem("titulo_medico");
    localStorage.removeItem("clinica_info");
    limpiarClinicaActiva();
    setUser(null);
    setModulos([]);
    setLicenciaInfo(null);
    setTieneRecepcionista(false);
    setTituloMedico(true);
    setClinicaInfo(null);
  };

  /** Actualiza el usuario en estado y localStorage (tras editar perfil) */
  const updateUser = (cambios) => {
    setUser(prev => {
      const updated = { ...prev, ...cambios };
      localStorage.setItem("user", JSON.stringify(updated));
      return updated;
    });
  };

  return (
    <AuthContext.Provider value={{ user, isAuth, modulos, licenciaInfo, tieneRecepcionista, tituloMedico, clinicaInfo, login, verificar2FA, loginConGoogle, logout, cargarModulos, cargarTieneRecepcionista, cargarPreferenciasClinica, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
