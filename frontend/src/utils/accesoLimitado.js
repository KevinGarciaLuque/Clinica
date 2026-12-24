// Recepción con acceso limitado (pre-clínica). El servidor bloquea lo demás;
// aquí solo se ocultan menús y botones.
export const esLimitado = (user) => user?.tipo === "RECEPCIONISTA" && !!user?.acceso_limitado;

const RUTAS = [/^\/pacientes$/, /^\/pacientes\/\d+\/perfil$/, /^\/citas$/, /^\/signos-vitales$/, /^\/perfil$/, /^\/recordatorios-whatsapp$/];
export const rutaPermitida = (path) => RUTAS.some((r) => r.test(path.replace(/\/+$/, "")));
