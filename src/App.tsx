import {
  useState,
  useEffect,
  type PointerEvent,
  type FormEvent,
  type ChangeEvent,
} from "react";
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
} from "firebase/firestore";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { db, auth } from "./firebase";
import styles from "./styles.module.css";

type ModoVista = "usuario" | "admin";
type VistaUsuario = "inicio" | "galeria" | "formulario" | "seguimiento";
type VistaAdmin = "resumen" | "perritos" | "solicitudes" | "visitas";

type EstadoPerrito = "Disponible" | "En proceso" | "Adoptado";
type EstadoSolicitud = "Recibida" | "En Revisión" | "Aprobada" | "Rechazada";
type EstadoVisita = "Pendiente" | "Confirmada" | "Completada" | "Cancelada";

interface PerfilUsuario {
  uid: string;
  nombre: string;
  correo: string;
  rol: "usuario" | "admin";
  creadoEn?: number;
}

interface Perrito {
  id: number;
  nombre: string;
  tamano: "Chico" | "Mediano" | "Grande";
  edad: "Cachorro" | "Adulto" | "Senior";
  genero: "Macho" | "Hembra";
  descripcion: string;
  foto: string;
  estado: EstadoPerrito;
  vacunado: boolean;
  esterilizado: boolean;
}

interface BorradorFormulario {
  nombre: string;
  correo: string;
  telefono: string;
  colonia: string;
  estiloVida: string;
}

interface SolicitudAdopcion {
  folio: string;
  uid: string;
  fechaCreacion: string;
  creadoEn: number;
  perritoId: number;
  perritoNombre: string;
  perritoFoto: string;
  solicitante: string;
  correo: string;
  telefono: string;
  colonia: string;
  estiloVida: string;
  estado: EstadoSolicitud;
  notaAdmin: string;
}

interface VisitaAgendada {
  id: number;
  uid: string;
  visitante: string;
  telefono: string;
  perritoId: number;
  perritoNombre: string;
  fecha: string;
  hora: string;
  estado: EstadoVisita;
}

interface RegistroEspera {
  id: number;
  uid: string;
  nombre: string;
  telefono: string;
  perritoInteres: string;
  tamanoPreferido: string;
  fechaRegistro: string;
  contactado: boolean;
}

interface ClickPaw {
  id: number;
  x: number;
  y: number;
}

const crearImagenRespaldo = (nombre: string): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
      <rect width="400" height="300" fill="#FFF4E6"/>
      <circle cx="200" cy="120" r="45" fill="#FFC857"/>
      <text x="200" y="132" font-size="40" text-anchor="middle">🐾</text>
      <text x="200" y="195" font-family="sans-serif" font-size="22" font-weight="bold" fill="#6B4226" text-anchor="middle">${nombre}</text>
      <text x="200" y="222" font-family="sans-serif" font-size="13" fill="#F28C38" text-anchor="middle">Sin fotografía</text>
    </svg>
  `)}`;

const PERRITOS_SEMILLA: Perrito[] = [
  {
    id: 1,
    nombre: "Canela",
    tamano: "Mediano",
    edad: "Cachorro",
    genero: "Hembra",
    descripcion: "Muy juguetona, sociable con niños y le encanta salir a caminar por las tardes.",
    foto: "/img/perro1.jpg",
    estado: "Disponible",
    vacunado: true,
    esterilizado: true,
  },
  {
    id: 2,
    nombre: "Bruno",
    tamano: "Grande",
    edad: "Adulto",
    genero: "Macho",
    descripcion: "Tranquilo, obediente y excelente compañero para casas con patio.",
    foto: "/img/perro2.jpg",
    estado: "Disponible",
    vacunado: true,
    esterilizado: true,
  },
  {
    id: 3,
    nombre: "Miel",
    tamano: "Chico",
    edad: "Cachorro",
    genero: "Hembra",
    descripcion: "Pequeña, curiosa e ideal para departamento. Ya usa tapete entrenador.",
    foto: "/img/perro3.jpg",
    estado: "Disponible",
    vacunado: true,
    esterilizado: false,
  },
  {
    id: 4,
    nombre: "Toby",
    tamano: "Mediano",
    edad: "Senior",
    genero: "Macho",
    descripcion: "Cariñoso y calmado, busca un hogar tranquilo donde tomar siestas al sol.",
    foto: "/img/perro4.jpg",
    estado: "Disponible",
    vacunado: true,
    esterilizado: true,
  },
];

const FRASES_PERRITO = [
  "¡Guau! ¡Adógtame! 🐾",
  "¡Me encanta jugar! 🎾",
  "¡Seré tu mejor amigo! 💛",
  "¡Moviendo la colita! 🦴",
];

const HORARIOS_SUGERIDOS = [
  { label: "10:30 AM", value: "10:30" },
  { label: "12:00 PM", value: "12:00" },
  { label: "04:00 PM", value: "16:00" },
  { label: "05:00 PM", value: "17:00" },
];

const traducirErrorAuth = (codigo?: string): string => {
  switch (codigo) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Correo o contraseña incorrectos.";
    case "auth/email-already-in-use":
      return "Ya existe una cuenta registrada con este correo.";
    case "auth/weak-password":
      return "La contraseña debe tener al menos 6 caracteres.";
    case "auth/invalid-email":
      return "Ingresa un correo electrónico válido.";
    case "auth/too-many-requests":
      return "Demasiados intentos. Espera un momento e inténtalo de nuevo.";
    default:
      return "No se pudo completar la operación. Verifica tus datos y conexión.";
  }
};

export default function App() {
  // --- AUTENTICACIÓN Y ROLES ---
  const [usuarioAuth, setUsuarioAuth] = useState<User | null>(null);
  const [perfilUsuario, setPerfilUsuario] = useState<PerfilUsuario | null>(null);
  const [modoVista, setModoVista] = useState<ModoVista>("usuario");
  const [vistaUsuario, setVistaUsuario] = useState<VistaUsuario>("inicio");
  const [vistaAdmin, setVistaAdmin] = useState<VistaAdmin>("resumen");

  const esAdmin = perfilUsuario?.rol === "admin";

  // --- DATOS SINCRONIZADOS EN TIEMPO REAL CON FIREBASE ---
  const [perritos, setPerritos] = useState<Perrito[]>([]);
  const [solicitudes, setSolicitudes] = useState<SolicitudAdopcion[]>([]);
  const [visitas, setVisitas] = useState<VisitaAgendada[]>([]);
  const [filaEspera, setFilaEspera] = useState<RegistroEspera[]>([]);
  const [cargandoNube, setCargandoNube] = useState(true);
  const [errorFirebase, setErrorFirebase] = useState("");

  // 1. Escuchar estado de sesión de Firebase Auth
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setUsuarioAuth(user);
      if (!user) {
        setPerfilUsuario(null);
        setModoVista("usuario");
      }
    });
    return () => unsubAuth();
  }, []);

  // 2. Escuchar el perfil y rol del usuario logueado en usuarios/{uid}
  useEffect(() => {
    if (!usuarioAuth) return;

    const unsubPerfil = onSnapshot(
      doc(db, "usuarios", usuarioAuth.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PerfilUsuario;
          setPerfilUsuario(data);
          if (data.rol !== "admin") {
            setModoVista("usuario");
          }
        } else {
          setPerfilUsuario({
            uid: usuarioAuth.uid,
            nombre: usuarioAuth.displayName || usuarioAuth.email?.split("@")[0] || "Usuario",
            correo: usuarioAuth.email || "",
            rol: "usuario",
          });
        }
      },
      (err) => {
        console.error("Error leyendo perfil:", err);
      }
    );

    return () => unsubPerfil();
  }, [usuarioAuth]);

  // 3. Escuchar catálogo público de perritos (visible para todos)
  useEffect(() => {
    const unsubPerritos = onSnapshot(
      collection(db, "perritos"),
      (snapshot) => {
        const lista = snapshot.docs
          .map((d) => d.data() as Perrito)
          .sort((a, b) => b.id - a.id);
        setPerritos(lista);
        setCargandoNube(false);
        setErrorFirebase("");
      },
      (error) => {
        console.error("Error Firestore (perritos):", error);
        setCargandoNube(false);
        setErrorFirebase(
          "No se pudo conectar con Firebase. Revisa tus credenciales y reglas de Firestore."
        );
      }
    );

    return () => unsubPerritos();
  }, []);

  // 4. Escuchar solicitudes, visitas y fila de espera según el rol
  useEffect(() => {
    if (!usuarioAuth || !perfilUsuario) {
      setSolicitudes([]);
      setVisitas([]);
      setFilaEspera([]);
      return;
    }

    const consultaSolicitudes = esAdmin
      ? collection(db, "solicitudes")
      : query(collection(db, "solicitudes"), where("uid", "==", usuarioAuth.uid));

    const consultaVisitas = esAdmin
      ? collection(db, "visitas")
      : query(collection(db, "visitas"), where("uid", "==", usuarioAuth.uid));

    const unsubSolicitudes = onSnapshot(consultaSolicitudes, (snapshot) => {
      const lista = snapshot.docs
        .map((d) => d.data() as SolicitudAdopcion)
        .sort((a, b) => (b.creadoEn || 0) - (a.creadoEn || 0));
      setSolicitudes(lista);
    });

    const unsubVisitas = onSnapshot(consultaVisitas, (snapshot) => {
      const lista = snapshot.docs
        .map((d) => d.data() as VisitaAgendada)
        .sort((a, b) => b.id - a.id);
      setVisitas(lista);
    });

    let unsubEspera = () => {};
    if (esAdmin) {
      unsubEspera = onSnapshot(collection(db, "filaEspera"), (snapshot) => {
        const lista = snapshot.docs
          .map((d) => d.data() as RegistroEspera)
          .sort((a, b) => b.id - a.id);
        setFilaEspera(lista);
      });
    } else {
      setFilaEspera([]);
    }

    return () => {
      unsubSolicitudes();
      unsubVisitas();
      unsubEspera();
    };
  }, [usuarioAuth, perfilUsuario, esAdmin]);

  // --- ESTADOS VISTA USUARIO ---
  const [indiceCarrusel, setIndiceCarrusel] = useState(0);
  const [perritoSeleccionadoId, setPerritoSeleccionadoId] = useState<number>(1);
  const [filtroTamano, setFiltroTamano] = useState("todos");
  const [filtroEdad, setFiltroEdad] = useState("todos");
  const [filtroGenero, setFiltroGenero] = useState("todos");
  const [filtroEstado, setFiltroEstado] = useState("todos");

  const [formAdopcion, setFormAdopcion] = useState<BorradorFormulario>(() => {
    try {
      const guardado = localStorage.getItem("adogtame_borrador");
      return guardado
        ? JSON.parse(guardado)
        : { nombre: "", correo: "", telefono: "", colonia: "", estiloVida: "" };
    } catch {
      return { nombre: "", correo: "", telefono: "", colonia: "", estiloVida: "" };
    }
  });

  // Autorrellenar nombre y correo del usuario autenticado si están vacíos en el formulario
  useEffect(() => {
    if (!perfilUsuario) return;
    setFormAdopcion((prev) => ({
      ...prev,
      nombre: prev.nombre || perfilUsuario.nombre,
      correo: prev.correo || perfilUsuario.correo,
    }));
  }, [perfilUsuario]);

  const [folioActivo, setFolioActivo] = useState<string>("");
  const [busquedaFolio, setBusquedaFolio] = useState("");

  // --- MODAL DE AUTENTICACIÓN (LOGIN / REGISTRO) ---
  const [modalAuthAbierto, setModalAuthAbierto] = useState(false);
  const [modoAuth, setModoAuth] = useState<"login" | "registro">("login");
  const [authNombre, setAuthNombre] = useState("");
  const [authCorreo, setAuthCorreo] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authCargando, setAuthCargando] = useState(false);

  // --- MODALES DE VISITA Y FILA DE ESPERA ---
  const [modalVisitaAbierto, setModalVisitaAbierto] = useState(false);
  const hoyISO = new Date().toISOString().split("T")[0];
  const [visitaNombre, setVisitaNombre] = useState("");
  const [visitaFecha, setVisitaFecha] = useState(hoyISO);
  const [visitaHora, setVisitaHora] = useState("11:00");
  const [visitaTelefono, setVisitaTelefono] = useState("");

  const [modalEsperaAbierto, setModalEsperaAbierto] = useState(false);
  const [esperaNombre, setEsperaNombre] = useState("");
  const [esperaTelefono, setEsperaTelefono] = useState("");
  const [esperaTamano, setEsperaTamano] = useState("Cualquiera");

  // --- MODAL ADMIN: CREAR / EDITAR PERRITO ---
  const [modalPerroAdminAbierto, setModalPerroAdminAbierto] = useState(false);
  const [perroEditandoId, setPerroEditandoId] = useState<number | null>(null);
  const [adminPerroNombre, setAdminPerroNombre] = useState("");
  const [adminPerroTamano, setAdminPerroTamano] = useState<Perrito["tamano"]>("Mediano");
  const [adminPerroEdad, setAdminPerroEdad] = useState<Perrito["edad"]>("Cachorro");
  const [adminPerroGenero, setAdminPerroGenero] = useState<Perrito["genero"]>("Macho");
  const [adminPerroEstado, setAdminPerroEstado] = useState<EstadoPerrito>("Disponible");
  const [adminPerroVacunado, setAdminPerroVacunado] = useState(true);
  const [adminPerroEsterilizado, setAdminPerroEsterilizado] = useState(true);
  const [adminPerroDesc, setAdminPerroDesc] = useState("");
  const [adminPerroFoto, setAdminPerroFoto] = useState("");

  const [filtroAdminSolicitud, setFiltroAdminSolicitud] = useState<string>("todas");
  const [notasTemporales, setNotasTemporales] = useState<Record<string, string>>({});

  // Mascota, toast y partículas de clic
  const [indiceFrase, setIndiceFrase] = useState(0);
  const [mascotaEmocionada, setMascotaEmocionada] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [clickPaws, setClickPaws] = useState<ClickPaw[]>([]);

  // Derivados seguros
  const perritosActivosCarrusel = perritos.filter((p) => p.estado !== "Adoptado");
  const listaCarrusel =
    perritosActivosCarrusel.length > 0 ? perritosActivosCarrusel : perritos;
  const perroCarrusel: Perrito | null =
    listaCarrusel.length > 0
      ? listaCarrusel[indiceCarrusel % listaCarrusel.length]
      : null;

  const perritoSeleccionado: Perrito | null =
    perritos.find((p) => p.id === perritoSeleccionadoId) || perritos[0] || null;

  const perritosFiltrados = perritos.filter(
    (p) =>
      (filtroTamano === "todos" || p.tamano === filtroTamano) &&
      (filtroEdad === "todos" || p.edad === filtroEdad) &&
      (filtroGenero === "todos" || p.genero === filtroGenero) &&
      (filtroEstado === "todos" || p.estado === filtroEstado)
  );

  const solicitudEnSeguimiento =
    solicitudes.find((s) => s.folio === folioActivo) || solicitudes[0] || null;

  const solicitudesAdminFiltradas = solicitudes.filter(
    (s) => filtroAdminSolicitud === "todas" || s.estado === filtroAdminSolicitud
  );

  const kpis = {
    disponibles: perritos.filter((p) => p.estado === "Disponible").length,
    enProceso: perritos.filter((p) => p.estado === "En proceso").length,
    adoptados: perritos.filter((p) => p.estado === "Adoptado").length,
    solicitudesPendientes: solicitudes.filter(
      (s) => s.estado === "Recibida" || s.estado === "En Revisión"
    ).length,
    visitasPendientes: visitas.filter(
      (v) => v.estado === "Pendiente" || v.estado === "Confirmada"
    ).length,
    enEsperaSinContactar: filaEspera.filter((f) => !f.contactado).length,
  };

  useEffect(() => {
    const manejarEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModalAuthAbierto(false);
        setModalVisitaAbierto(false);
        setModalEsperaAbierto(false);
        setModalPerroAdminAbierto(false);
      }
    };
    window.addEventListener("keydown", manejarEscape);
    return () => window.removeEventListener("keydown", manejarEscape);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = setTimeout(() => setToastMsg(""), 3400);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  const mostrarToast = (texto: string) => setToastMsg(texto);

  const navegarUsuario = (vista: VistaUsuario) => {
    setModoVista("usuario");
    setVistaUsuario(vista);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const navegarAdmin = (vista: VistaAdmin) => {
    if (!esAdmin) return;
    setModoVista("admin");
    setVistaAdmin(vista);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // --- FLUJO DE REGISTRO E INICIO DE SESIÓN ---
  const abrirModalAuth = (modo: "login" | "registro" = "login") => {
    setModoAuth(modo);
    setAuthError("");
    setAuthPassword("");
    setModalAuthAbierto(true);
  };

  const manejarSubmitAuth = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthCargando(true);

    try {
      if (modoAuth === "registro") {
        const cred = await createUserWithEmailAndPassword(
          auth,
          authCorreo.trim(),
          authPassword
        );
        const nuevoPerfil: PerfilUsuario = {
          uid: cred.user.uid,
          nombre: authNombre.trim(),
          correo: authCorreo.trim().toLowerCase(),
          rol: "usuario",
          creadoEn: Date.now(),
        };
        await setDoc(doc(db, "usuarios", cred.user.uid), nuevoPerfil);
        mostrarToast(`¡Bienvenido(a), ${nuevoPerfil.nombre}! Cuenta creada 🐾`);
      } else {
        await signInWithEmailAndPassword(auth, authCorreo.trim(), authPassword);
        mostrarToast("Sesión iniciada correctamente 🐾");
      }

      setModalAuthAbierto(false);
      setAuthNombre("");
      setAuthCorreo("");
      setAuthPassword("");
    } catch (err) {
      const codigo = (err as { code?: string })?.code;
      setAuthError(traducirErrorAuth(codigo));
    } finally {
      setAuthCargando(false);
    }
  };

  const cerrarSesion = async () => {
    await signOut(auth);
    setModoVista("usuario");
    setVistaUsuario("inicio");
    mostrarToast("Has cerrado sesión.");
  };

  // Helper para exigir cuenta antes de acciones personales
  const exigirSesion = (mensaje: string): boolean => {
    if (!usuarioAuth) {
      mostrarToast(mensaje);
      abrirModalAuth("login");
      return false;
    }
    return true;
  };

  // --- ANIMACIÓN DE PATA NEGRA AL HACER CLIC ---
  const manejarPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const selectorClickeable = [
      "button",
      "a",
      `.${styles.btn}`,
      `.${styles.navBtn}`,
      `.${styles.iconBtn}`,
      `.${styles.chipBtn}`,
      `.${styles.dogCard}`,
      `.${styles.dogMascotBox}`,
      `.${styles.brand}`,
    ].join(", ");

    if (!target.closest(selectorClickeable)) return;

    const id = Date.now() + Math.random();
    setClickPaws((prev) => [...prev, { id, x: e.clientX, y: e.clientY }]);
    setTimeout(() => {
      setClickPaws((prev) => prev.filter((paw) => paw.id !== id));
    }, 580);
  };

  // --- ACCIONES DE USUARIO ---
  const seleccionarPerrito = (perro: Perrito) => {
    setPerritoSeleccionadoId(perro.id);
    mostrarToast(`Seleccionaste a ${perro.nombre} (${perro.estado})`);
  };

  const seleccionarYAdoptar = (perro: Perrito) => {
    if (perro.estado === "Adoptado") {
      setPerritoSeleccionadoId(perro.id);
      if (exigirSesion("Inicia sesión para unirte a la fila de espera.")) {
        setEsperaNombre(perfilUsuario?.nombre || "");
        setModalEsperaAbierto(true);
      }
      return;
    }
    setPerritoSeleccionadoId(perro.id);
    navegarUsuario("formulario");
  };

  const abrirVisita = () => {
    if (!exigirSesion("Inicia sesión o crea una cuenta para agendar una visita.")) return;
    setVisitaNombre(perfilUsuario?.nombre || "");
    setModalVisitaAbierto(true);
  };

  const abrirEspera = () => {
    if (!exigirSesion("Inicia sesión o crea una cuenta para unirte a la fila de espera.")) return;
    setEsperaNombre(perfilUsuario?.nombre || "");
    setModalEsperaAbierto(true);
  };

  const acariciarPerrito = () => {
    setIndiceFrase((prev) => (prev + 1) % FRASES_PERRITO.length);
    setMascotaEmocionada(false);
    setTimeout(() => setMascotaEmocionada(true), 10);
    setTimeout(() => setMascotaEmocionada(false), 600);
  };

  const guardarBorrador = () => {
    localStorage.setItem("adogtame_borrador", JSON.stringify(formAdopcion));
    mostrarToast("Borrador guardado en este dispositivo 🐾");
  };

  const enviarAdopcion = async (e: FormEvent) => {
    e.preventDefault();
    if (!exigirSesion("Inicia sesión o regístrate para enviar tu solicitud.")) return;
    if (!usuarioAuth) return;

    if (!perritoSeleccionado) {
      mostrarToast("Primero selecciona un perrito en la galería.");
      return;
    }
    if (perritoSeleccionado.estado === "Adoptado") {
      mostrarToast("Este perrito ya fue adoptado. Selecciona otro en la galería.");
      return;
    }

    const nuevoFolio = `ADG-${String(Date.now()).slice(-5)}`;
    const nuevaSolicitud: SolicitudAdopcion = {
      folio: nuevoFolio,
      uid: usuarioAuth.uid,
      fechaCreacion: hoyISO,
      creadoEn: Date.now(),
      perritoId: perritoSeleccionado.id,
      perritoNombre: perritoSeleccionado.nombre,
      perritoFoto: perritoSeleccionado.foto,
      solicitante: formAdopcion.nombre.trim(),
      correo: formAdopcion.correo.trim(),
      telefono: formAdopcion.telefono.trim(),
      colonia: formAdopcion.colonia.trim(),
      estiloVida: formAdopcion.estiloVida.trim(),
      estado: "Recibida",
      notaAdmin: "Tu solicitud fue recibida correctamente. El refugio la revisará pronto.",
    };

    try {
      await setDoc(doc(db, "solicitudes", nuevoFolio), nuevaSolicitud);
      setFolioActivo(nuevoFolio);
      mostrarToast(`¡Solicitud enviada! Folio: ${nuevoFolio} 🐾`);
      navegarUsuario("seguimiento");
    } catch (err) {
      console.error(err);
      mostrarToast("Error al enviar la solicitud. Verifica tu conexión.");
    }
  };

  const confirmarVisita = async (e: FormEvent) => {
    e.preventDefault();
    if (!usuarioAuth || !perritoSeleccionado) return;

    const nuevaVisita: VisitaAgendada = {
      id: Date.now(),
      uid: usuarioAuth.uid,
      visitante: visitaNombre.trim(),
      telefono: visitaTelefono.trim(),
      perritoId: perritoSeleccionado.id,
      perritoNombre: perritoSeleccionado.nombre,
      fecha: visitaFecha,
      hora: visitaHora,
      estado: "Pendiente",
    };

    try {
      await setDoc(doc(db, "visitas", String(nuevaVisita.id)), nuevaVisita);
      setVisitaTelefono("");
      setModalVisitaAbierto(false);
      mostrarToast(
        `Visita agendada para conocer a ${perritoSeleccionado.nombre} el ${visitaFecha} 📅`
      );
    } catch (err) {
      console.error(err);
      mostrarToast("No se pudo guardar la visita.");
    }
  };

  const registrarFilaEspera = async (e: FormEvent) => {
    e.preventDefault();
    if (!usuarioAuth) return;

    const nuevoRegistro: RegistroEspera = {
      id: Date.now(),
      uid: usuarioAuth.uid,
      nombre: esperaNombre.trim(),
      telefono: esperaTelefono.trim(),
      perritoInteres: perritoSeleccionado ? perritoSeleccionado.nombre : "General",
      tamanoPreferido: esperaTamano,
      fechaRegistro: hoyISO,
      contactado: false,
    };

    try {
      await setDoc(doc(db, "filaEspera", String(nuevoRegistro.id)), nuevoRegistro);
      setEsperaTelefono("");
      setModalEsperaAbierto(false);
      mostrarToast("Te registramos en la fila de espera del refugio 💛");
    } catch (err) {
      console.error(err);
      mostrarToast("No se pudo guardar tu registro.");
    }
  };

  const buscarPorFolio = (e: FormEvent) => {
    e.preventDefault();
    const limpio = busquedaFolio.trim().toUpperCase();
    const encontrada = solicitudes.find((s) => s.folio.toUpperCase() === limpio);
    if (encontrada) {
      setFolioActivo(encontrada.folio);
      mostrarToast(`Mostrando seguimiento del folio ${encontrada.folio}`);
    } else {
      mostrarToast(`No se encontró el folio "${limpio}" en tu cuenta.`);
    }
  };

  // --- ACCIONES DE ADMINISTRADOR (CRUD EN FIRESTORE) ---
  const cargarPerritosIniciales = async () => {
    try {
      await Promise.all(
        PERRITOS_SEMILLA.map((perro) =>
          setDoc(doc(db, "perritos", String(perro.id)), perro)
        )
      );
      mostrarToast("Se cargaron los 4 perritos iniciales en Firebase 🐾");
    } catch (err) {
      console.error(err);
      mostrarToast("Error al cargar los perritos iniciales.");
    }
  };

  const abrirModalCrearPerro = () => {
    setPerroEditandoId(null);
    setAdminPerroNombre("");
    setAdminPerroTamano("Mediano");
    setAdminPerroEdad("Cachorro");
    setAdminPerroGenero("Macho");
    setAdminPerroEstado("Disponible");
    setAdminPerroVacunado(true);
    setAdminPerroEsterilizado(true);
    setAdminPerroDesc("");
    setAdminPerroFoto("");
    setModalPerroAdminAbierto(true);
  };

  const abrirModalEditarPerro = (perro: Perrito) => {
    setPerroEditandoId(perro.id);
    setAdminPerroNombre(perro.nombre);
    setAdminPerroTamano(perro.tamano);
    setAdminPerroEdad(perro.edad);
    setAdminPerroGenero(perro.genero);
    setAdminPerroEstado(perro.estado);
    setAdminPerroVacunado(perro.vacunado);
    setAdminPerroEsterilizado(perro.esterilizado);
    setAdminPerroDesc(perro.descripcion);
    setAdminPerroFoto(perro.foto);
    setModalPerroAdminAbierto(true);
  };

  const manejarArchivoImagenAdmin = (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;

    const reader = new FileReader();
    reader.onload = (evento) => {
      const imgTemp = new Image();
      imgTemp.onload = () => {
        const canvas = document.createElement("canvas");
        const maxLado = 600;
        const escala = Math.min(1, maxLado / Math.max(imgTemp.width, imgTemp.height));
        canvas.width = imgTemp.width * escala;
        canvas.height = imgTemp.height * escala;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(imgTemp, 0, 0, canvas.width, canvas.height);
        setAdminPerroFoto(canvas.toDataURL("image/jpeg", 0.75));
      };
      imgTemp.src = evento.target?.result as string;
    };
    reader.readAsDataURL(archivo);
  };

  const guardarPerroAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminPerroFoto) {
      mostrarToast("Selecciona una fotografía del perrito.");
      return;
    }

    const idFinal = perroEditandoId !== null ? perroEditandoId : Date.now();
    const datosPerro: Perrito = {
      id: idFinal,
      nombre: adminPerroNombre.trim(),
      tamano: adminPerroTamano,
      edad: adminPerroEdad,
      genero: adminPerroGenero,
      estado: adminPerroEstado,
      vacunado: adminPerroVacunado,
      esterilizado: adminPerroEsterilizado,
      descripcion: adminPerroDesc.trim(),
      foto: adminPerroFoto,
    };

    try {
      await setDoc(doc(db, "perritos", String(idFinal)), datosPerro);
      mostrarToast(
        perroEditandoId !== null
          ? `Ficha de ${datosPerro.nombre} actualizada ✅`
          : `¡${datosPerro.nombre} publicado en el catálogo! 🐾`
      );
      setModalPerroAdminAbierto(false);
    } catch (err) {
      console.error(err);
      mostrarToast("Error al guardar. Verifica tus permisos de administrador.");
    }
  };

  const eliminarPerroAdmin = async (perro: Perrito) => {
    const confirmar = window.confirm(
      `¿Seguro que deseas eliminar la ficha de ${perro.nombre}?`
    );
    if (!confirmar) return;

    try {
      await deleteDoc(doc(db, "perritos", String(perro.id)));
      mostrarToast(`Se eliminó la ficha de ${perro.nombre}.`);
    } catch (err) {
      console.error(err);
      mostrarToast("No se pudo eliminar la ficha.");
    }
  };

  const cambiarEstadoPerroRapido = async (id: number, nuevoEstado: EstadoPerrito) => {
    try {
      await updateDoc(doc(db, "perritos", String(id)), { estado: nuevoEstado });
      mostrarToast(`Estado del perrito actualizado a "${nuevoEstado}".`);
    } catch (err) {
      console.error(err);
      mostrarToast("Error al actualizar el estado.");
    }
  };

  const actualizarSolicitudAdmin = async (
    solicitud: SolicitudAdopcion,
    nuevoEstado: EstadoSolicitud
  ) => {
    const notaActualizada =
      notasTemporales[solicitud.folio] !== undefined
        ? notasTemporales[solicitud.folio]
        : solicitud.notaAdmin;

    try {
      await updateDoc(doc(db, "solicitudes", solicitud.folio), {
        estado: nuevoEstado,
        notaAdmin: notaActualizada,
      });

      const perroExiste = perritos.some((p) => p.id === solicitud.perritoId);
      if (perroExiste) {
        if (nuevoEstado === "En Revisión") {
          const perroActual = perritos.find((p) => p.id === solicitud.perritoId);
          if (perroActual?.estado === "Disponible") {
            await updateDoc(doc(db, "perritos", String(solicitud.perritoId)), {
              estado: "En proceso",
            });
          }
        } else if (nuevoEstado === "Aprobada") {
          await updateDoc(doc(db, "perritos", String(solicitud.perritoId)), {
            estado: "Adoptado",
          });
        } else if (nuevoEstado === "Rechazada") {
          const hayOtraActiva = solicitudes.some(
            (s) =>
              s.perritoId === solicitud.perritoId &&
              s.folio !== solicitud.folio &&
              (s.estado === "En Revisión" || s.estado === "Aprobada")
          );
          if (!hayOtraActiva) {
            await updateDoc(doc(db, "perritos", String(solicitud.perritoId)), {
              estado: "Disponible",
            });
          }
        }
      }

      mostrarToast(`Solicitud ${solicitud.folio} actualizada a "${nuevoEstado}".`);
    } catch (err) {
      console.error(err);
      mostrarToast("No se pudo actualizar la solicitud.");
    }
  };

  const guardarSoloNotaAdmin = async (folio: string) => {
    const nota = notasTemporales[folio];
    if (nota === undefined) return;
    try {
      await updateDoc(doc(db, "solicitudes", folio), { notaAdmin: nota });
      mostrarToast(`Nota guardada para el folio ${folio} 📝`);
    } catch (err) {
      console.error(err);
      mostrarToast("No se pudo guardar la nota.");
    }
  };

  const cambiarEstadoVisitaAdmin = async (id: number, estado: EstadoVisita) => {
    try {
      await updateDoc(doc(db, "visitas", String(id)), { estado });
      mostrarToast(`Visita marcada como "${estado}".`);
    } catch (err) {
      console.error(err);
      mostrarToast("Error al actualizar la visita.");
    }
  };

  const toggleContactadoEspera = async (item: RegistroEspera) => {
    try {
      await updateDoc(doc(db, "filaEspera", String(item.id)), {
        contactado: !item.contactado,
      });
    } catch (err) {
      console.error(err);
      mostrarToast("No se pudo actualizar el registro.");
    }
  };

  const eliminarEspera = async (id: number) => {
    try {
      await deleteDoc(doc(db, "filaEspera", String(id)));
      mostrarToast("Registro eliminado de la fila de espera.");
    } catch (err) {
      console.error(err);
      mostrarToast("No se pudo eliminar el registro.");
    }
  };

  const claseEstadoPerro = (estado: EstadoPerrito) => {
    if (estado === "Disponible") return styles.statusDisponible;
    if (estado === "En proceso") return styles.statusProceso;
    return styles.statusAdoptado;
  };

  return (
    <div className={styles.appShell} onPointerDown={manejarPointerDown}>
      {/* Cinta decorativa superior */}
      <div className={styles.pawTrailTop} aria-hidden="true">
        {modoVista === "admin" ? (
          <span>🛡️ PANEL DE ADMINISTRACIÓN • GESTIÓN DEL REFUGIO ADOGTAME 🐾</span>
        ) : (
          <>
            <span>🐾</span><span>🦴</span><span>🐾</span><span>🧡</span>
            <span>🐾</span><span>🦴</span><span>🐾</span>
          </>
        )}
      </div>

      {/* Barra de navegación */}
      <header
        className={`${styles.navbar} ${modoVista === "admin" ? styles.navbarAdmin : ""}`}
      >
        <div
          className={styles.brand}
          onClick={() =>
            modoVista === "admin" ? navegarAdmin("resumen") : navegarUsuario("inicio")
          }
        >
          <span className={styles.brandLogo} aria-hidden="true">
            {modoVista === "admin" ? "🛡️" : "🐾"}
          </span>
          <div>
            <h1>ADOGTAME</h1>
            <small className={styles.brandSub}>
              {modoVista === "admin" ? "Modo Administrador" : "Un hogar lleno de cariño"}
            </small>
          </div>
        </div>

        <nav className={styles.navLinks}>
          {modoVista === "usuario" ? (
            <>
              {(["inicio", "galeria", "formulario", "seguimiento"] as VistaUsuario[]).map(
                (item) => (
                  <button
                    key={item}
                    className={`${styles.navBtn} ${
                      vistaUsuario === item ? styles.active : ""
                    }`}
                    onClick={() => navegarUsuario(item)}
                  >
                    {item === "inicio" && "Inicio"}
                    {item === "galeria" && "Galería"}
                    {item === "formulario" && "Adoptar"}
                    {item === "seguimiento" && "Seguimiento"}
                  </button>
                )
              )}

              {!usuarioAuth ? (
                <button
                  className={styles.roleBtn}
                  onClick={() => abrirModalAuth("login")}
                >
                  👤 Iniciar sesión
                </button>
              ) : (
                <>
                  {esAdmin && (
                    <button
                      className={styles.roleBtnAdmin}
                      onClick={() => navegarAdmin("resumen")}
                    >
                      🛡️ Panel Admin
                    </button>
                  )}
                  <span className={styles.userPill} title={perfilUsuario?.correo}>
                    👤 {perfilUsuario?.nombre || "Cuenta"}
                  </span>
                  <button className={styles.roleBtn} onClick={cerrarSesion}>
                    Salir
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              {(["resumen", "perritos", "solicitudes", "visitas"] as VistaAdmin[]).map(
                (item) => (
                  <button
                    key={item}
                    className={`${styles.navBtn} ${
                      vistaAdmin === item ? styles.active : ""
                    }`}
                    onClick={() => navegarAdmin(item)}
                  >
                    {item === "resumen" && "Resumen"}
                    {item === "perritos" && `Perritos (${perritos.length})`}
                    {item === "solicitudes" &&
                      `Solicitudes (${kpis.solicitudesPendientes})`}
                    {item === "visitas" &&
                      `Visitas y Espera (${kpis.visitasPendientes})`}
                  </button>
                )
              )}
              <button
                className={styles.roleBtnAdmin}
                onClick={() => navegarUsuario("inicio")}
              >
                👁️ Ver como Usuario
              </button>
              <button className={styles.roleBtn} onClick={cerrarSesion}>
                Salir
              </button>
            </>
          )}
        </nav>
      </header>

      <main className={styles.container}>
        {errorFirebase && (
          <div className={styles.adminNoteBox} style={{ marginBottom: "18px" }}>
            <strong>⚠️ Aviso de conexión:</strong>
            <p>{errorFirebase}</p>
          </div>
        )}

        {/* ===================================================== */}
        {/*                  VISTAS DE USUARIO                    */}
        {/* ===================================================== */}
        {modoVista === "usuario" && (
          <>
            {/* VISTA 1: INICIO */}
            {vistaUsuario === "inicio" && (
              <section className={styles.viewFade}>
                <div className={styles.inicioGrid}>
                  <div
                    className={`${styles.panelCard} ${styles.decoratedCard} ${styles.carouselPanel}`}
                  >
                    <div className={styles.cornerDeco} aria-hidden="true">🦴</div>
                    <div>
                      <div className={styles.sectionHeader}>
                        <h2>🐾 Perritos buscando hogar</h2>
                        {listaCarrusel.length > 1 && (
                          <div className={styles.carouselControls}>
                            <button
                              className={styles.iconBtn}
                              aria-label="Anterior"
                              onClick={() =>
                                setIndiceCarrusel(
                                  (prev) =>
                                    (prev - 1 + listaCarrusel.length) % listaCarrusel.length
                                )
                              }
                            >
                              ◀
                            </button>
                            <button
                              className={styles.iconBtn}
                              aria-label="Siguiente"
                              onClick={() =>
                                setIndiceCarrusel((prev) => (prev + 1) % listaCarrusel.length)
                              }
                            >
                              ▶
                            </button>
                          </div>
                        )}
                      </div>

                      {cargandoNube ? (
                        <div className={styles.emptyState}>
                          Cargando perritos desde Firebase... 🐾
                        </div>
                      ) : perroCarrusel ? (
                        <article className={styles.carouselCard}>
                          <div className={styles.carouselImgFrame}>
                            <span
                              className={`${styles.statusBadge} ${claseEstadoPerro(
                                perroCarrusel.estado
                              )}`}
                            >
                              {perroCarrusel.estado}
                            </span>
                            <img
                              src={perroCarrusel.foto}
                              alt={perroCarrusel.nombre}
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = crearImagenRespaldo(perroCarrusel.nombre);
                              }}
                            />
                          </div>
                          <div className={styles.carouselBody}>
                            <div>
                              <h3>{perroCarrusel.nombre}</h3>
                              <div className={styles.tagsRow}>
                                <span className={styles.tag}>{perroCarrusel.tamano}</span>
                                <span className={styles.tag}>{perroCarrusel.edad}</span>
                                <span className={styles.tag}>{perroCarrusel.genero}</span>
                              </div>
                              <p>{perroCarrusel.descripcion}</p>
                            </div>
                            <button
                              className={`${styles.btn} ${styles.btnPrimary} ${styles.btnPaw}`}
                              onClick={() => seleccionarYAdoptar(perroCarrusel)}
                            >
                              {perroCarrusel.estado === "Adoptado"
                                ? "Unirme a fila de espera"
                                : "Quiero adogtarlo"}
                            </button>
                          </div>
                        </article>
                      ) : (
                        <div className={styles.emptyState}>
                          Aún no hay perritos registrados en la base de datos.
                        </div>
                      )}
                    </div>

                    <div className={styles.commitmentStrip}>
                      <div className={styles.commitmentItem}>
                        <span className={styles.commitmentIcon} aria-hidden="true">💉</span>
                        <div>
                          <strong>Vacunados</strong>
                          <small>Esquema al día</small>
                        </div>
                      </div>
                      <div className={styles.commitmentItem}>
                        <span className={styles.commitmentIcon} aria-hidden="true">✂️</span>
                        <div>
                          <strong>Esterilizados</strong>
                          <small>Listos para su hogar</small>
                        </div>
                      </div>
                      <div className={styles.commitmentItem}>
                        <span className={styles.commitmentIcon} aria-hidden="true">💛</span>
                        <div>
                          <strong>Adopción responsable</strong>
                          <small>Acompañamiento inicial</small>
                        </div>
                      </div>
                    </div>
                  </div>

                  <aside
                    className={`${styles.panelCard} ${styles.locacionCard} ${styles.decoratedCard}`}
                  >
                    <div className={styles.cornerDeco} aria-hidden="true">🏠</div>
                    <div>
                      <h2>Locación del Refugio</h2>
                      <p className={styles.locacionTexto}>
                        Visítanos para convivir con nuestros perritos en un espacio seguro.
                      </p>
                    </div>

                    <div className={styles.mapWrapper}>
                      <iframe
                        className={styles.realMap}
                        title="Ubicación del Refugio ADOGTAME"
                        src="https://www.openstreetmap.org/export/embed.html?bbox=-98.9750%2C18.8000%2C-98.9300%2C18.8350&layer=mapnik&marker=18.8170%2C-98.9525"
                        loading="lazy"
                      />
                      <div className={styles.mapAddress}>
                        <strong>📍 Refugio ADOGTAME</strong>
                        <span>
                          Av. Reforma #245, Col. Centro • Lun a Dom 10:00 AM – 6:00 PM
                        </span>
                        <a
                          href="https://maps.google.com/?q=18.8170,-98.9525"
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.mapLink}
                        >
                          Abrir ruta en Google Maps ↗
                        </a>
                      </div>
                    </div>

                    <button
                      className={`${styles.btn} ${styles.btnPrimary} ${styles.btnPaw} ${styles.fullWidth}`}
                      onClick={() => navegarUsuario("galeria")}
                    >
                      Ver todos los perritos
                    </button>
                  </aside>
                </div>

                <div className={styles.boneDivider} aria-hidden="true">
                  <span /><i>🦴</i><span />
                </div>

                <div className={styles.stepsSection}>
                  <h2 className={styles.sectionTitleCenter}>
                    🐾 ¿Cómo adoptar en ADOGTAME?
                  </h2>
                  <div className={styles.stepsGrid}>
                    <article className={styles.stepCard}>
                      <span className={styles.stepNumber}>1</span>
                      <div className={styles.stepEmoji} aria-hidden="true">🔍</div>
                      <h3>Conoce</h3>
                      <p>
                        Explora la galería y filtra por tamaño, edad o género hasta encontrar a
                        tu amigo ideal.
                      </p>
                    </article>
                    <article className={styles.stepCard}>
                      <span className={styles.stepNumber}>2</span>
                      <div className={styles.stepEmoji} aria-hidden="true">📅</div>
                      <h3>Agenda visita</h3>
                      <p>
                        Reserva fecha y hora para convivir con él en el refugio y confirmar que
                        hacen buena pareja.
                      </p>
                    </article>
                    <article className={styles.stepCard}>
                      <span className={styles.stepNumber}>3</span>
                      <div className={styles.stepEmoji} aria-hidden="true">📝</div>
                      <h3>Envía solicitud</h3>
                      <p>
                        Crea tu cuenta, llena el formulario y recibe tu folio único para el
                        proceso de evaluación.
                      </p>
                    </article>
                    <article className={styles.stepCard}>
                      <span className={styles.stepNumber}>4</span>
                      <div className={styles.stepEmoji} aria-hidden="true">🏡</div>
                      <h3>Da seguimiento</h3>
                      <p>
                        Consulta tu avance desde tu cuenta en tiempo real conforme el refugio
                        revisa tu solicitud.
                      </p>
                    </article>
                  </div>
                </div>

                <div
                  className={`${styles.panelCard} ${styles.decoratedCard} ${styles.requirementsCard}`}
                >
                  <div className={styles.cornerDeco} aria-hidden="true">📋</div>
                  <div>
                    <h2>Requisitos básicos para adoptar</h2>
                    <p className={styles.subtitleText}>
                      Antes de llenar tu solicitud, asegúrate de contar con lo siguiente:
                    </p>
                    <ul className={styles.requirementsList}>
                      <li>
                        <strong>🪪 Identificación oficial vigente:</strong> INE o pasaporte de
                        la persona mayor de edad responsable.
                      </li>
                      <li>
                        <strong>🏠 Comprobante de domicilio:</strong> Recibo reciente (luz,
                        agua o teléfono, no mayor a 3 meses).
                      </li>
                      <li>
                        <strong>💛 Espacio y compromiso:</strong> Entorno seguro acorde al
                        tamaño del perrito y tiempo para sus paseos y cuidados.
                      </li>
                    </ul>
                  </div>

                  <div className={styles.requirementsAction}>
                    <p>¿Cumples con los requisitos y ya elegiste a tu compañero?</p>
                    <button
                      className={`${styles.btn} ${styles.btnPrimary} ${styles.btnPaw} ${styles.fullWidth}`}
                      onClick={() => navegarUsuario("formulario")}
                    >
                      Ir al formulario
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* VISTA 2: GALERÍA */}
            {vistaUsuario === "galeria" && (
              <section className={styles.viewFade}>
                <div className={styles.galeriaTopBar}>
                  <div>
                    <h2>🐾 Galería de Adopción</h2>
                    <p className={styles.subtitleText}>
                      Haz clic en cualquier ficha para seleccionarlo, agendar una visita o
                      postularte.
                    </p>
                  </div>
                </div>

                <div className={styles.filtersBar}>
                  <div className={styles.filterGroup}>
                    <label htmlFor="filter-tamano">Tamaño</label>
                    <select
                      id="filter-tamano"
                      value={filtroTamano}
                      onChange={(e) => setFiltroTamano(e.target.value)}
                    >
                      <option value="todos">Todos</option>
                      <option value="Chico">Chico</option>
                      <option value="Mediano">Mediano</option>
                      <option value="Grande">Grande</option>
                    </select>
                  </div>
                  <div className={styles.filterGroup}>
                    <label htmlFor="filter-edad">Edad</label>
                    <select
                      id="filter-edad"
                      value={filtroEdad}
                      onChange={(e) => setFiltroEdad(e.target.value)}
                    >
                      <option value="todos">Todas</option>
                      <option value="Cachorro">Cachorro</option>
                      <option value="Adulto">Adulto</option>
                      <option value="Senior">Senior</option>
                    </select>
                  </div>
                  <div className={styles.filterGroup}>
                    <label htmlFor="filter-genero">Género</label>
                    <select
                      id="filter-genero"
                      value={filtroGenero}
                      onChange={(e) => setFiltroGenero(e.target.value)}
                    >
                      <option value="todos">Todos</option>
                      <option value="Macho">Macho</option>
                      <option value="Hembra">Hembra</option>
                    </select>
                  </div>
                  <div className={styles.filterGroup}>
                    <label htmlFor="filter-estado">Disponibilidad</label>
                    <select
                      id="filter-estado"
                      value={filtroEstado}
                      onChange={(e) => setFiltroEstado(e.target.value)}
                    >
                      <option value="todos">Todos</option>
                      <option value="Disponible">Disponible</option>
                      <option value="En proceso">En proceso</option>
                      <option value="Adoptado">Adoptado</option>
                    </select>
                  </div>
                </div>

                <div className={styles.galeriaLayout}>
                  <div className={styles.dogsGrid}>
                    {cargandoNube ? (
                      <div className={styles.emptyState}>Cargando catálogo... 🐾</div>
                    ) : perritosFiltrados.length === 0 ? (
                      <div className={styles.emptyState}>
                        No hay perritos que coincidan con esos filtros.
                      </div>
                    ) : (
                      perritosFiltrados.map((p) => (
                        <article
                          key={p.id}
                          className={`${styles.dogCard} ${
                            perritoSeleccionado && p.id === perritoSeleccionado.id
                              ? styles.selected
                              : ""
                          } ${p.estado === "Adoptado" ? styles.dogCardAdopted : ""}`}
                          onClick={() => seleccionarPerrito(p)}
                        >
                          <div className={styles.dogImgFrame}>
                            <span
                              className={`${styles.statusBadge} ${claseEstadoPerro(p.estado)}`}
                            >
                              {p.estado}
                            </span>
                            <img
                              src={p.foto}
                              alt={p.nombre}
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = crearImagenRespaldo(p.nombre);
                              }}
                            />
                          </div>
                          <div className={styles.dogCardBody}>
                            <div>
                              <h3>{p.nombre}</h3>
                              <div className={styles.tagsRow}>
                                <span className={styles.tag}>{p.tamano}</span>
                                <span className={styles.tag}>{p.edad}</span>
                                <span className={styles.tag}>{p.genero}</span>
                              </div>
                              <div className={styles.healthRow}>
                                {p.vacunado && (
                                  <span className={styles.healthChip}>💉 Vacunado</span>
                                )}
                                {p.esterilizado && (
                                  <span className={styles.healthChip}>✂️ Esterilizado</span>
                                )}
                              </div>
                            </div>
                            <button
                              className={`${styles.btn} ${
                                p.estado === "Adoptado"
                                  ? styles.btnOutline
                                  : styles.btnPrimary
                              } ${styles.btnPaw} ${styles.fullWidth}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                seleccionarYAdoptar(p);
                              }}
                            >
                              {p.estado === "Adoptado" ? "Ya adoptado 🏡" : "Adógtame"}
                            </button>
                          </div>
                        </article>
                      ))
                    )}
                  </div>

                  <aside className={styles.galeriaSidebar}>
                    <div
                      className={`${styles.panelCard} ${styles.actionsBox} ${styles.decoratedCard}`}
                    >
                      <div className={styles.cornerDeco} aria-hidden="true">💛</div>
                      <h3>
                        {perritoSeleccionado
                          ? `Conoce a ${perritoSeleccionado.nombre}`
                          : "Selecciona un perrito"}
                      </h3>
                      {perritoSeleccionado && (
                        <span
                          className={styles.badgeMiel}
                          style={{ alignSelf: "flex-start" }}
                        >
                          Estado: {perritoSeleccionado.estado}
                        </span>
                      )}
                      <button
                        className={`${styles.btn} ${styles.btnPrimary} ${styles.btnPaw} ${styles.fullWidth}`}
                        disabled={
                          !perritoSeleccionado ||
                          perritoSeleccionado.estado === "Adoptado"
                        }
                        onClick={() => navegarUsuario("formulario")}
                      >
                        {perritoSeleccionado?.estado === "Adoptado"
                          ? "Ya encontró hogar"
                          : "Adógtame"}
                      </button>
                      <button
                        className={`${styles.btn} ${styles.btnAccent} ${styles.btnPaw} ${styles.fullWidth}`}
                        disabled={!perritoSeleccionado}
                        onClick={abrirVisita}
                      >
                        Agendar visita
                      </button>
                      <button
                        className={`${styles.btn} ${styles.btnOutline} ${styles.btnPaw} ${styles.fullWidth}`}
                        onClick={abrirEspera}
                      >
                        Fila de espera
                      </button>
                    </div>

                    {/* Mascota animada */}
                    <div
                      className={`${styles.dogMascotBox} ${
                        mascotaEmocionada ? styles.excited : ""
                      }`}
                      onClick={acariciarPerrito}
                      title="¡Haz clic para acariciarme!"
                    >
                      <div className={styles.dogSpeech}>{FRASES_PERRITO[indiceFrase]}</div>

                      <svg
                        className={styles.animatedDogSvg}
                        viewBox="0 0 220 175"
                        width="205"
                        height="162"
                        aria-label="Perrito animado interactivo"
                      >
                        <g>
                          <text className={styles.heart1} x="34" y="45" fontSize="16">🧡</text>
                          <text className={styles.heart2} x="158" y="38" fontSize="14">💛</text>
                        </g>
                        <ellipse cx="102" cy="154" rx="54" ry="9" fill="#6B4226" opacity="0.18" />
                        <g className={styles.dogTailGroup}>
                          <path
                            d="M56 122 Q24 94 34 68"
                            stroke="#6B4226"
                            strokeWidth="11"
                            strokeLinecap="round"
                            fill="none"
                          />
                          <circle cx="34" cy="68" r="6" fill="#FFC857" />
                        </g>
                        <g>
                          <ellipse cx="98" cy="118" rx="40" ry="32" fill="#F28C38" />
                          <ellipse cx="110" cy="120" rx="22" ry="24" fill="#FFF4E6" />
                          <ellipse cx="68" cy="142" rx="14" ry="9" fill="#6B4226" />
                          <rect
                            x="86"
                            y="122"
                            width="13"
                            height="28"
                            rx="6.5"
                            fill="#F28C38"
                            stroke="#6B4226"
                            strokeWidth="2"
                          />
                          <rect
                            x="112"
                            y="122"
                            width="13"
                            height="28"
                            rx="6.5"
                            fill="#F28C38"
                            stroke="#6B4226"
                            strokeWidth="2"
                          />
                          <ellipse cx="92.5" cy="150" rx="8" ry="5" fill="#FFF4E6" />
                          <ellipse cx="118.5" cy="150" rx="8" ry="5" fill="#FFF4E6" />
                        </g>
                        <path
                          d="M76 92 Q104 102 128 90"
                          stroke="#FFC857"
                          strokeWidth="9"
                          strokeLinecap="round"
                          fill="none"
                        />
                        <circle cx="106" cy="99" r="6" fill="#6B4226" />
                        <circle cx="106" cy="99" r="3" fill="#FFC857" />
                        <g className={styles.dogHeadGroup}>
                          <ellipse
                            className={styles.dogEarLeft}
                            cx="68"
                            cy="64"
                            rx="12"
                            ry="25"
                            transform="rotate(22 68 64)"
                            fill="#6B4226"
                          />
                          <ellipse
                            className={styles.dogEarRight}
                            cx="138"
                            cy="64"
                            rx="12"
                            ry="25"
                            transform="rotate(-22 138 64)"
                            fill="#6B4226"
                          />
                          <circle cx="103" cy="64" r="32" fill="#F28C38" />
                          <circle cx="117" cy="57" r="13" fill="#6B4226" opacity="0.85" />
                          <g className={styles.dogEyes}>
                            <circle cx="90" cy="57" r="5" fill="#6B4226" />
                            <circle cx="88.5" cy="55.5" r="1.8" fill="#FFFFFF" />
                            <circle cx="117" cy="57" r="5" fill="#FFFFFF" />
                            <circle cx="117" cy="57" r="3" fill="#6B4226" />
                            <circle cx="116" cy="55.8" r="1.2" fill="#FFFFFF" />
                          </g>
                          <ellipse cx="104" cy="74" rx="18" ry="13" fill="#FFF4E6" />
                          <ellipse cx="104" cy="68" rx="6.5" ry="4.5" fill="#6B4226" />
                          <ellipse cx="102" cy="66.8" rx="2" ry="1" fill="#FFFFFF" opacity="0.7" />
                          <path
                            className={styles.dogTongue}
                            d="M99 78 Q104 93 109 78 Z"
                            fill="#FF7B89"
                          />
                          <path
                            d="M93 77 Q104 83 115 77"
                            stroke="#6B4226"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            fill="none"
                          />
                        </g>
                        <g className={styles.dogBall}>
                          <circle
                            cx="174"
                            cy="142"
                            r="12"
                            fill="#FFC857"
                            stroke="#6B4226"
                            strokeWidth="2"
                          />
                          <path
                            d="M165 136 Q174 142 183 136"
                            stroke="#FFFFFF"
                            strokeWidth="2"
                            fill="none"
                          />
                        </g>
                      </svg>

                      <span className={styles.mascotCaption}>¡Tócame para saludar! 🐾</span>
                    </div>
                  </aside>
                </div>
              </section>
            )}

            {/* VISTA 3: FORMULARIO DE ADOPCIÓN */}
            {vistaUsuario === "formulario" && (
              <section className={styles.viewFade}>
                <div
                  className={`${styles.formWrapper} ${styles.panelCard} ${styles.decoratedCard}`}
                >
                  <div className={styles.cornerDeco} aria-hidden="true">🐾</div>
                  <h2>Solicitud de Adopción</h2>

                  {!usuarioAuth && (
                    <div className={styles.adminNoteBox} style={{ marginTop: "14px" }}>
                      <strong>👤 Necesitas una cuenta para enviar tu solicitud</strong>
                      <p style={{ margin: "6px 0 10px" }}>
                        Crea tu cuenta gratis o inicia sesión para guardar tu trámite y darle
                        seguimiento desde cualquier dispositivo.
                      </p>
                      <div className={styles.adminItemActions}>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                          onClick={() => abrirModalAuth("registro")}
                        >
                          Crear cuenta
                        </button>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                          onClick={() => abrirModalAuth("login")}
                        >
                          Ya tengo cuenta
                        </button>
                      </div>
                    </div>
                  )}

                  {perritoSeleccionado ? (
                    <>
                      <div className={styles.selectedDogBanner}>
                        <div className={styles.bannerImgFrame}>
                          <img
                            src={perritoSeleccionado.foto}
                            alt={perritoSeleccionado.nombre}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = crearImagenRespaldo(
                                perritoSeleccionado.nombre
                              );
                            }}
                          />
                        </div>
                        <div>
                          <span className={styles.badgeMiel}>
                            Perrito seleccionado • {perritoSeleccionado.estado}
                          </span>
                          <h3>{perritoSeleccionado.nombre}</h3>
                          <p>{perritoSeleccionado.descripcion}</p>
                        </div>
                      </div>

                      <form onSubmit={enviarAdopcion}>
                        <div className={styles.formGrid}>
                          <div className={styles.field}>
                            <label htmlFor="input-nombre">Nombre completo *</label>
                            <input
                              id="input-nombre"
                              type="text"
                              required
                              placeholder="Ej. Mariana López"
                              value={formAdopcion.nombre}
                              onChange={(e) =>
                                setFormAdopcion({ ...formAdopcion, nombre: e.target.value })
                              }
                            />
                          </div>
                          <div className={styles.field}>
                            <label htmlFor="input-correo">Correo electrónico *</label>
                            <input
                              id="input-correo"
                              type="email"
                              required
                              placeholder="correo@ejemplo.com"
                              value={formAdopcion.correo}
                              onChange={(e) =>
                                setFormAdopcion({ ...formAdopcion, correo: e.target.value })
                              }
                            />
                          </div>
                          <div className={styles.field}>
                            <label htmlFor="input-telefono">Teléfono / WhatsApp *</label>
                            <input
                              id="input-telefono"
                              type="tel"
                              required
                              placeholder="777 555 1234"
                              value={formAdopcion.telefono}
                              onChange={(e) =>
                                setFormAdopcion({
                                  ...formAdopcion,
                                  telefono: e.target.value,
                                })
                              }
                            />
                          </div>
                          <div className={styles.field}>
                            <label htmlFor="input-colonia">Colonia / Ciudad *</label>
                            <input
                              id="input-colonia"
                              type="text"
                              required
                              placeholder="Ej. Centro, Cuautla"
                              value={formAdopcion.colonia}
                              onChange={(e) =>
                                setFormAdopcion({ ...formAdopcion, colonia: e.target.value })
                              }
                            />
                          </div>
                        </div>

                        <div className={styles.field}>
                          <label htmlFor="input-estilo-vida">
                            Descripción de hogar y estilo de vida *
                          </label>
                          <textarea
                            id="input-estilo-vida"
                            rows={4}
                            required
                            placeholder="Cuéntanos si vives en casa o departamento, si tienes patio o mascotas y cuánto tiempo pasarás con él..."
                            value={formAdopcion.estiloVida}
                            onChange={(e) =>
                              setFormAdopcion({
                                ...formAdopcion,
                                estiloVida: e.target.value,
                              })
                            }
                          />
                        </div>

                        <div className={styles.formFooter}>
                          <div className={styles.formButtons}>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnAccent} ${styles.btnPaw}`}
                              onClick={guardarBorrador}
                            >
                              Guardar borrador
                            </button>
                            <button
                              type="submit"
                              className={`${styles.btn} ${styles.btnPrimary} ${styles.btnPaw}`}
                            >
                              Enviar solicitud
                            </button>
                          </div>
                          <div className={styles.pawHeartBadge} aria-hidden="true">🐾💛</div>
                        </div>
                      </form>
                    </>
                  ) : (
                    <div className={styles.emptyState} style={{ marginTop: "16px" }}>
                      No hay perritos disponibles en este momento. Revisa la galería primero.
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* VISTA 4: SEGUIMIENTO DE SOLICITUD */}
            {vistaUsuario === "seguimiento" && (
              <section className={styles.viewFade}>
                <div
                  className={`${styles.panelCard} ${styles.trackingCard} ${styles.decoratedCard}`}
                >
                  {!usuarioAuth ? (
                    <div className={styles.emptyState}>
                      <h3>🔒 Inicia sesión para ver tus trámites</h3>
                      <p className={styles.subtitleText} style={{ margin: "8px 0 16px" }}>
                        Tus solicitudes de adopción y visitas agendadas están vinculadas a tu
                        cuenta personal.
                      </p>
                      <div
                        className={styles.adminItemActions}
                        style={{ justifyContent: "center" }}
                      >
                        <button
                          className={`${styles.btn} ${styles.btnPrimary} ${styles.btnPaw}`}
                          onClick={() => abrirModalAuth("login")}
                        >
                          Iniciar sesión
                        </button>
                        <button
                          className={`${styles.btn} ${styles.btnAccent}`}
                          onClick={() => abrirModalAuth("registro")}
                        >
                          Crear cuenta
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <form onSubmit={buscarPorFolio} className={styles.trackingSearchBox}>
                        <input
                          type="text"
                          placeholder="Buscar en mis folios (ej. ADG-12345)"
                          value={busquedaFolio}
                          onChange={(e) => setBusquedaFolio(e.target.value)}
                        />
                        <button
                          type="submit"
                          className={`${styles.btn} ${styles.btnAccent} ${styles.btnSm}`}
                        >
                          Consultar
                        </button>
                      </form>

                      {solicitudes.length > 0 && (
                        <div className={styles.trackingListChips}>
                          <small>Mis trámites:</small>
                          {solicitudes.slice(0, 6).map((s) => (
                            <button
                              key={s.folio}
                              type="button"
                              className={`${styles.chipBtn} ${
                                solicitudEnSeguimiento?.folio === s.folio
                                  ? styles.chipActive
                                  : ""
                              }`}
                              onClick={() => setFolioActivo(s.folio)}
                            >
                              {s.folio} ({s.perritoNombre})
                            </button>
                          ))}
                        </div>
                      )}

                      {solicitudEnSeguimiento ? (
                        <>
                          <div className={styles.trackingHeader}>
                            <div>
                              <span
                                className={`${styles.statusPill} ${
                                  solicitudEnSeguimiento.estado === "Aprobada"
                                    ? styles.statusPillApproved
                                    : solicitudEnSeguimiento.estado === "Rechazada"
                                    ? styles.statusPillRejected
                                    : ""
                                }`}
                              >
                                Folio {solicitudEnSeguimiento.folio} •{" "}
                                {solicitudEnSeguimiento.estado}
                              </span>
                              <h2>Seguimiento de Adopción</h2>
                              <p>
                                Solicitante:{" "}
                                <strong>{solicitudEnSeguimiento.solicitante}</strong> •
                                Perrito:{" "}
                                <strong>{solicitudEnSeguimiento.perritoNombre}</strong>
                              </p>
                            </div>
                            <div className={styles.trackingPaw}>🐾</div>
                          </div>

                          <div className={styles.timeline}>
                            <div className={`${styles.step} ${styles.completed}`}>
                              <div className={styles.stepCircle}>✓</div>
                              <span>Solicitud Recibida</span>
                            </div>

                            <div
                              className={`${styles.stepLine} ${
                                solicitudEnSeguimiento.estado !== "Recibida"
                                  ? styles.active
                                  : ""
                              }`}
                            />

                            <div
                              className={`${styles.step} ${
                                solicitudEnSeguimiento.estado === "En Revisión"
                                  ? styles.current
                                  : solicitudEnSeguimiento.estado === "Aprobada" ||
                                    solicitudEnSeguimiento.estado === "Rechazada"
                                  ? styles.completed
                                  : ""
                              }`}
                            >
                              <div className={styles.stepCircle}>
                                {solicitudEnSeguimiento.estado === "Aprobada" ||
                                solicitudEnSeguimiento.estado === "Rechazada"
                                  ? "✓"
                                  : "2"}
                              </div>
                              <span>En Revisión</span>
                            </div>

                            <div
                              className={`${styles.stepLine} ${
                                solicitudEnSeguimiento.estado === "Aprobada" ||
                                solicitudEnSeguimiento.estado === "Rechazada"
                                  ? styles.active
                                  : ""
                              }`}
                            />

                            <div
                              className={`${styles.step} ${
                                solicitudEnSeguimiento.estado === "Aprobada"
                                  ? styles.completed
                                  : solicitudEnSeguimiento.estado === "Rechazada"
                                  ? styles.rejectedStep
                                  : ""
                              }`}
                            >
                              <div className={styles.stepCircle}>
                                {solicitudEnSeguimiento.estado === "Aprobada"
                                  ? "✓"
                                  : solicitudEnSeguimiento.estado === "Rechazada"
                                  ? "✕"
                                  : "3"}
                              </div>
                              <span>
                                {solicitudEnSeguimiento.estado === "Rechazada"
                                  ? "No aprobada"
                                  : "Confirmación"}
                              </span>
                            </div>
                          </div>

                          {solicitudEnSeguimiento.notaAdmin && (
                            <div className={styles.adminNoteBox}>
                              <strong>💬 Mensaje del Refugio:</strong>
                              <p>{solicitudEnSeguimiento.notaAdmin}</p>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className={styles.emptyState}>
                          Aún no tienes solicitudes enviadas con esta cuenta. Ve a la galería y
                          elige a tu perrito.
                        </div>
                      )}

                      {visitas.length > 0 && (
                        <div className={styles.visitSummaryBox}>
                          <h3>📅 Mis visitas agendadas</h3>
                          {visitas.slice(0, 5).map((v) => (
                            <div key={v.id} className={styles.visitCardItem}>
                              <div>
                                <strong>{v.perritoNombre}</strong> — {v.fecha} a las {v.hora}{" "}
                                hrs
                              </div>
                              <span className={styles.tag}>{v.estado}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}

                  <div className={styles.contactBox} style={{ marginTop: "16px" }}>
                    <h3>🦴 Datos de contacto</h3>
                    <p>
                      Si tienes dudas sobre el avance de tu trámite, comunícate directamente
                      con nosotros:
                    </p>
                    <p className={styles.contactPhone}>
                      📞 Información: <strong>777 555 1234</strong>
                    </p>
                  </div>
                </div>
              </section>
            )}
          </>
        )}

        {/* ===================================================== */}
        {/*                VISTAS DE ADMINISTRADOR                */}
        {/* ===================================================== */}
        {modoVista === "admin" && esAdmin && (
          <section className={styles.viewFade}>
            {/* SUBVISTA ADMIN 1: RESUMEN */}
            {vistaAdmin === "resumen" && (
              <>
                <div className={styles.adminHeaderBar}>
                  <div>
                    <h2>🛡️ Panel de Control del Refugio</h2>
                    <p className={styles.subtitleText}>
                      Sesión de administrador: <strong>{perfilUsuario?.correo}</strong>
                    </p>
                  </div>
                  <div className={styles.adminItemActions}>
                    {perritos.length === 0 && (
                      <button
                        className={`${styles.btn} ${styles.btnAccent}`}
                        onClick={cargarPerritosIniciales}
                      >
                        ✨ Cargar 4 perritos iniciales
                      </button>
                    )}
                    <button
                      className={`${styles.btn} ${styles.btnPrimary} ${styles.btnPaw}`}
                      onClick={abrirModalCrearPerro}
                    >
                      + Nuevo perrito
                    </button>
                  </div>
                </div>

                <div className={styles.kpiGrid}>
                  <div className={styles.kpiCard}>
                    <span className={styles.kpiValue}>{kpis.disponibles}</span>
                    <span className={styles.kpiLabel}>🐾 Disponibles</span>
                  </div>
                  <div className={styles.kpiCard}>
                    <span className={styles.kpiValue}>{kpis.enProceso}</span>
                    <span className={styles.kpiLabel}>⏳ En proceso</span>
                  </div>
                  <div className={styles.kpiCard}>
                    <span className={styles.kpiValue}>{kpis.adoptados}</span>
                    <span className={styles.kpiLabel}>🏡 Adoptados</span>
                  </div>
                  <div className={styles.kpiCard}>
                    <span className={styles.kpiValue}>{kpis.solicitudesPendientes}</span>
                    <span className={styles.kpiLabel}>📝 Solicitudes activas</span>
                  </div>
                  <div className={styles.kpiCard}>
                    <span className={styles.kpiValue}>{kpis.visitasPendientes}</span>
                    <span className={styles.kpiLabel}>📅 Visitas próximas</span>
                  </div>
                  <div className={styles.kpiCard}>
                    <span className={styles.kpiValue}>{kpis.enEsperaSinContactar}</span>
                    <span className={styles.kpiLabel}>🔔 En espera por contactar</span>
                  </div>
                </div>

                <div className={styles.adminGridTwo}>
                  <div className={`${styles.panelCard} ${styles.decoratedCard}`}>
                    <div className={styles.sectionHeader}>
                      <h3>📝 Últimas solicitudes</h3>
                      <button
                        className={`${styles.btn} ${styles.btnAccent} ${styles.btnSm}`}
                        onClick={() => navegarAdmin("solicitudes")}
                      >
                        Gestionar todas
                      </button>
                    </div>
                    <div className={styles.adminList}>
                      {solicitudes.length === 0 ? (
                        <div className={styles.emptyState}>Sin solicitudes todavía.</div>
                      ) : (
                        solicitudes.slice(0, 3).map((s) => (
                          <div key={s.folio} className={styles.adminItemCard}>
                            <div className={styles.adminItemTop}>
                              <strong>
                                {s.folio} • {s.solicitante}
                              </strong>
                              <span className={styles.tag}>{s.estado}</span>
                            </div>
                            <small className={styles.adminItemMeta}>
                              Perrito: {s.perritoNombre} • Fecha: {s.fechaCreacion}
                            </small>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className={`${styles.panelCard} ${styles.decoratedCard}`}>
                    <div className={styles.sectionHeader}>
                      <h3>📅 Próximas visitas</h3>
                      <button
                        className={`${styles.btn} ${styles.btnAccent} ${styles.btnSm}`}
                        onClick={() => navegarAdmin("visitas")}
                      >
                        Ver agenda
                      </button>
                    </div>
                    <div className={styles.adminList}>
                      {visitas.length === 0 ? (
                        <div className={styles.emptyState}>Sin visitas agendadas.</div>
                      ) : (
                        visitas.slice(0, 3).map((v) => (
                          <div key={v.id} className={styles.adminItemCard}>
                            <div className={styles.adminItemTop}>
                              <strong>
                                {v.visitante} → {v.perritoNombre}
                              </strong>
                              <span className={styles.tag}>{v.estado}</span>
                            </div>
                            <small className={styles.adminItemMeta}>
                              {v.fecha} a las {v.hora} hrs • Tel: {v.telefono}
                            </small>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* SUBVISTA ADMIN 2: GESTIÓN DE PERRITOS */}
            {vistaAdmin === "perritos" && (
              <>
                <div className={styles.adminHeaderBar}>
                  <div>
                    <h2>🐾 Gestión del Catálogo de Perritos</h2>
                    <p className={styles.subtitleText}>
                      Agrega nuevas mascotas, edita su información o actualiza su disponibilidad.
                    </p>
                  </div>
                  <div className={styles.adminItemActions}>
                    {perritos.length === 0 && (
                      <button
                        className={`${styles.btn} ${styles.btnAccent}`}
                        onClick={cargarPerritosIniciales}
                      >
                        ✨ Cargar 4 perritos iniciales
                      </button>
                    )}
                    <button
                      className={`${styles.btn} ${styles.btnPrimary} ${styles.btnPaw}`}
                      onClick={abrirModalCrearPerro}
                    >
                      + Subir nuevo perrito
                    </button>
                  </div>
                </div>

                <div className={styles.adminList}>
                  {perritos.length === 0 ? (
                    <div className={styles.emptyState}>
                      Tu catálogo en Firebase está vacío.
                    </div>
                  ) : (
                    perritos.map((p) => (
                      <div key={p.id} className={`${styles.panelCard} ${styles.adminDogRow}`}>
                        <div className={styles.adminDogThumb}>
                          <img
                            src={p.foto}
                            alt={p.nombre}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = crearImagenRespaldo(p.nombre);
                            }}
                          />
                        </div>

                        <div className={styles.adminDogInfo}>
                          <div className={styles.adminItemTop}>
                            <h3>{p.nombre}</h3>
                            <span className={`${styles.tag} ${claseEstadoPerro(p.estado)}`}>
                              {p.estado}
                            </span>
                          </div>
                          <p className={styles.subtitleText}>{p.descripcion}</p>
                          <div className={styles.tagsRow}>
                            <span className={styles.tag}>{p.tamano}</span>
                            <span className={styles.tag}>{p.edad}</span>
                            <span className={styles.tag}>{p.genero}</span>
                            {p.vacunado && <span className={styles.healthChip}>💉 Vacunado</span>}
                            {p.esterilizado && (
                              <span className={styles.healthChip}>✂️ Esterilizado</span>
                            )}
                          </div>
                        </div>

                        <div className={styles.adminDogControls}>
                          <select
                            aria-label={`Estado de ${p.nombre}`}
                            value={p.estado}
                            onChange={(e) =>
                              cambiarEstadoPerroRapido(p.id, e.target.value as EstadoPerrito)
                            }
                          >
                            <option value="Disponible">Disponible</option>
                            <option value="En proceso">En proceso</option>
                            <option value="Adoptado">Adoptado</option>
                          </select>
                          <div className={styles.adminItemActions}>
                            <button
                              className={`${styles.btn} ${styles.btnAccent} ${styles.btnSm}`}
                              onClick={() => abrirModalEditarPerro(p)}
                            >
                              ✏️ Editar
                            </button>
                            <button
                              className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`}
                              onClick={() => eliminarPerroAdmin(p)}
                            >
                              🗑️ Eliminar
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}

            {/* SUBVISTA ADMIN 3: GESTIÓN DE SOLICITUDES */}
            {vistaAdmin === "solicitudes" && (
              <>
                <div className={styles.adminHeaderBar}>
                  <div>
                    <h2>📝 Gestión de Solicitudes de Adopción</h2>
                    <p className={styles.subtitleText}>
                      Al cambiar una solicitud a "En Revisión" o "Aprobada", el estado del
                      perrito se actualiza automáticamente.
                    </p>
                  </div>
                  <div className={styles.filterGroup}>
                    <select
                      aria-label="Filtrar solicitudes"
                      value={filtroAdminSolicitud}
                      onChange={(e) => setFiltroAdminSolicitud(e.target.value)}
                    >
                      <option value="todas">Todas las etapas</option>
                      <option value="Recibida">Recibidas</option>
                      <option value="En Revisión">En Revisión</option>
                      <option value="Aprobada">Aprobadas</option>
                      <option value="Rechazada">Rechazadas</option>
                    </select>
                  </div>
                </div>

                <div className={styles.adminList}>
                  {solicitudesAdminFiltradas.length === 0 ? (
                    <div className={styles.emptyState}>
                      No hay solicitudes en esta categoría.
                    </div>
                  ) : (
                    solicitudesAdminFiltradas.map((s) => (
                      <article
                        key={s.folio}
                        className={`${styles.panelCard} ${styles.decoratedCard}`}
                      >
                        <div className={styles.adminItemTop}>
                          <div>
                            <span className={styles.badgeMiel}>
                              {s.folio} • {s.fechaCreacion}
                            </span>
                            <h3>
                              {s.solicitante} solicita adoptar a {s.perritoNombre}
                            </h3>
                          </div>
                          <span className={styles.tag}>{s.estado}</span>
                        </div>

                        <div className={styles.adminItemMeta}>
                          <span>📧 {s.correo}</span> • <span>📞 {s.telefono}</span> •{" "}
                          <span>📍 {s.colonia}</span>
                        </div>

                        <p className={styles.adminQuote}>"{s.estiloVida}"</p>

                        <div className={styles.adminNoteRow}>
                          <input
                            type="text"
                            className={styles.adminNoteInput}
                            placeholder="Escribe una nota visible para el adoptante en Seguimiento..."
                            value={
                              notasTemporales[s.folio] !== undefined
                                ? notasTemporales[s.folio]
                                : s.notaAdmin
                            }
                            onChange={(e) =>
                              setNotasTemporales({
                                ...notasTemporales,
                                [s.folio]: e.target.value,
                              })
                            }
                          />
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                            onClick={() => guardarSoloNotaAdmin(s.folio)}
                          >
                            Guardar nota
                          </button>
                        </div>

                        <div className={styles.adminItemActions}>
                          <button
                            className={`${styles.btn} ${styles.btnAccent} ${styles.btnSm}`}
                            onClick={() => actualizarSolicitudAdmin(s, "En Revisión")}
                          >
                            🔍 Pasar a Revisión
                          </button>
                          <button
                            className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
                            onClick={() => actualizarSolicitudAdmin(s, "Aprobada")}
                          >
                            ✓ Aprobar adopción
                          </button>
                          <button
                            className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`}
                            onClick={() => actualizarSolicitudAdmin(s, "Rechazada")}
                          >
                            ✕ Rechazar
                          </button>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              </>
            )}

            {/* SUBVISTA ADMIN 4: VISITAS Y FILA DE ESPERA */}
            {vistaAdmin === "visitas" && (
              <div className={styles.adminGridTwo}>
                <div className={`${styles.panelCard} ${styles.decoratedCard}`}>
                  <h3>📅 Agenda de Visitas ({visitas.length})</h3>
                  <p className={styles.subtitleText} style={{ marginBottom: "14px" }}>
                    Confirma o cierra las convivencias presenciales agendadas por usuarios.
                  </p>

                  <div className={styles.adminList}>
                    {visitas.length === 0 ? (
                      <div className={styles.emptyState}>No hay visitas programadas.</div>
                    ) : (
                      visitas.map((v) => (
                        <div key={v.id} className={styles.adminItemCard}>
                          <div className={styles.adminItemTop}>
                            <strong>
                              {v.visitante} → {v.perritoNombre}
                            </strong>
                            <span className={styles.tag}>{v.estado}</span>
                          </div>
                          <div className={styles.adminItemMeta}>
                            📅 {v.fecha} • 🕒 {v.hora} hrs • 📞 {v.telefono}
                          </div>
                          <div className={styles.adminItemActions}>
                            <button
                              className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
                              onClick={() => cambiarEstadoVisitaAdmin(v.id, "Confirmada")}
                            >
                              Confirmar
                            </button>
                            <button
                              className={`${styles.btn} ${styles.btnAccent} ${styles.btnSm}`}
                              onClick={() => cambiarEstadoVisitaAdmin(v.id, "Completada")}
                            >
                              Completada
                            </button>
                            <button
                              className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`}
                              onClick={() => cambiarEstadoVisitaAdmin(v.id, "Cancelada")}
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className={`${styles.panelCard} ${styles.decoratedCard}`}>
                  <h3>🔔 Fila de Espera ({filaEspera.length})</h3>
                  <p className={styles.subtitleText} style={{ marginBottom: "14px" }}>
                    Personas interesadas esperando disponibilidad de un perrito.
                  </p>

                  <div className={styles.adminList}>
                    {filaEspera.length === 0 ? (
                      <div className={styles.emptyState}>La fila de espera está vacía.</div>
                    ) : (
                      filaEspera.map((item) => (
                        <div key={item.id} className={styles.adminItemCard}>
                          <div className={styles.adminItemTop}>
                            <strong>{item.nombre}</strong>
                            <span className={styles.tag}>
                              {item.contactado ? "Contactado ✓" : "Pendiente"}
                            </span>
                          </div>
                          <div className={styles.adminItemMeta}>
                            Interés: <strong>{item.perritoInteres}</strong> • Tamaño:{" "}
                            {item.tamanoPreferido}
                            <br />📞 {item.telefono} • Registro: {item.fechaRegistro}
                          </div>
                          <div className={styles.adminItemActions}>
                            <button
                              className={`${styles.btn} ${styles.btnAccent} ${styles.btnSm}`}
                              onClick={() => toggleContactadoEspera(item)}
                            >
                              {item.contactado ? "Marcar pendiente" : "Marcar contactado"}
                            </button>
                            <button
                              className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`}
                              onClick={() => eliminarEspera(item.id)}
                            >
                              Quitar
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      <footer className={styles.footerDeco}>
        <p>🐾 <strong>ADOGTAME</strong> • Adopta con amor, cambia una vida 🦴</p>
      </footer>

      {/* ================= MODAL INICIAR SESIÓN / CREAR CUENTA ================= */}
      {modalAuthAbierto && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalAuthAbierto(false);
          }}
        >
          <div className={styles.modalCard}>
            <div className={styles.modalHeader}>
              <h3>
                {modoAuth === "login" ? "👤 Iniciar sesión" : "🐾 Crear cuenta en ADOGTAME"}
              </h3>
              <button
                type="button"
                className={styles.closeModalBtn}
                onClick={() => setModalAuthAbierto(false)}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>

            <div className={styles.authTabs}>
              <button
                type="button"
                className={`${styles.authTabBtn} ${
                  modoAuth === "login" ? styles.authTabActive : ""
                }`}
                onClick={() => {
                  setModoAuth("login");
                  setAuthError("");
                }}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                className={`${styles.authTabBtn} ${
                  modoAuth === "registro" ? styles.authTabActive : ""
                }`}
                onClick={() => {
                  setModoAuth("registro");
                  setAuthError("");
                }}
              >
                Crear cuenta
              </button>
            </div>

            <form onSubmit={manejarSubmitAuth} className={styles.modalForm}>
              {modoAuth === "registro" && (
                <div className={styles.field}>
                  <label htmlFor="auth-nombre">Nombre completo *</label>
                  <input
                    id="auth-nombre"
                    type="text"
                    required
                    placeholder="Ej. Ana García"
                    value={authNombre}
                    onChange={(e) => setAuthNombre(e.target.value)}
                  />
                </div>
              )}

              <div className={styles.field}>
                <label htmlFor="auth-email">Correo electrónico *</label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  placeholder="tu-correo@ejemplo.com"
                  value={authCorreo}
                  onChange={(e) => setAuthCorreo(e.target.value)}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="auth-pass">Contraseña *</label>
                <input
                  id="auth-pass"
                  type="password"
                  required
                  minLength={6}
                  placeholder="Mínimo 6 caracteres"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                />
              </div>

              {authError && <p className={styles.errorText}>{authError}</p>}

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setModalAuthAbierto(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={authCargando}
                  className={`${styles.btn} ${styles.btnPrimary} ${styles.btnPaw}`}
                >
                  {authCargando
                    ? "Procesando..."
                    : modoAuth === "login"
                    ? "Entrar"
                    : "Registrarme"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL AGENDAR VISITA ================= */}
      {modalVisitaAbierto && perritoSeleccionado && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalVisitaAbierto(false);
          }}
        >
          <div className={styles.modalCard}>
            <div className={styles.modalHeader}>
              <h3>📅 Agendar visita al refugio</h3>
              <button
                type="button"
                className={styles.closeModalBtn}
                onClick={() => setModalVisitaAbierto(false)}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>

            <div className={styles.modalDogMini}>
              <img
                src={perritoSeleccionado.foto}
                alt={perritoSeleccionado.nombre}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = crearImagenRespaldo(perritoSeleccionado.nombre);
                }}
              />
              <div>
                <span className={styles.badgeMiel}>Convivencia presencial</span>
                <h4>{perritoSeleccionado.nombre}</h4>
              </div>
            </div>

            <form onSubmit={confirmarVisita} className={styles.modalForm}>
              <div className={styles.field}>
                <label htmlFor="visita-nombre">Tu nombre completo *</label>
                <input
                  id="visita-nombre"
                  type="text"
                  required
                  placeholder="Ej. Carlos Mendoza"
                  value={visitaNombre}
                  onChange={(e) => setVisitaNombre(e.target.value)}
                />
              </div>

              <div className={styles.formGrid}>
                <div className={styles.field}>
                  <label htmlFor="visita-fecha">Selecciona la fecha *</label>
                  <input
                    id="visita-fecha"
                    type="date"
                    min={hoyISO}
                    required
                    value={visitaFecha}
                    onChange={(e) => setVisitaFecha(e.target.value)}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="visita-hora">Selecciona la hora *</label>
                  <input
                    id="visita-hora"
                    type="time"
                    min="10:00"
                    max="17:30"
                    required
                    value={visitaHora}
                    onChange={(e) => setVisitaHora(e.target.value)}
                  />
                </div>
              </div>

              <div className={styles.timePresets}>
                <span>Horarios sugeridos:</span>
                <div className={styles.presetChips}>
                  {HORARIOS_SUGERIDOS.map((h) => (
                    <button
                      key={h.value}
                      type="button"
                      className={styles.chipBtn}
                      onClick={() => setVisitaHora(h.value)}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.field}>
                <label htmlFor="visita-telefono">Teléfono de confirmación *</label>
                <input
                  id="visita-telefono"
                  type="tel"
                  required
                  placeholder="777 555 1234"
                  value={visitaTelefono}
                  onChange={(e) => setVisitaTelefono(e.target.value)}
                />
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setModalVisitaAbierto(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`${styles.btn} ${styles.btnPrimary} ${styles.btnPaw}`}
                >
                  Confirmar visita
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL FILA DE ESPERA ================= */}
      {modalEsperaAbierto && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalEsperaAbierto(false);
          }}
        >
          <div className={styles.modalCard}>
            <div className={styles.modalHeader}>
              <h3>🔔 Unirse a la Fila de Espera</h3>
              <button
                type="button"
                className={styles.closeModalBtn}
                onClick={() => setModalEsperaAbierto(false)}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>
            <p className={styles.subtitleText} style={{ marginBottom: "14px" }}>
              Te avisaremos en cuanto{" "}
              <strong>{perritoSeleccionado?.nombre || "un perrito"}</strong> o uno similar esté
              disponible para adopción.
            </p>
            <form onSubmit={registrarFilaEspera} className={styles.modalForm}>
              <div className={styles.field}>
                <label htmlFor="espera-nombre">Tu nombre *</label>
                <input
                  id="espera-nombre"
                  type="text"
                  required
                  placeholder="Ej. Sofía Ramírez"
                  value={esperaNombre}
                  onChange={(e) => setEsperaNombre(e.target.value)}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="espera-telefono">Teléfono / WhatsApp *</label>
                <input
                  id="espera-telefono"
                  type="tel"
                  required
                  placeholder="777 555 1234"
                  value={esperaTelefono}
                  onChange={(e) => setEsperaTelefono(e.target.value)}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="espera-tamano">Tamaño preferido</label>
                <select
                  id="espera-tamano"
                  value={esperaTamano}
                  onChange={(e) => setEsperaTamano(e.target.value)}
                >
                  <option value="Cualquiera">Cualquiera</option>
                  <option value="Chico">Chico</option>
                  <option value="Mediano">Mediano</option>
                  <option value="Grande">Grande</option>
                </select>
              </div>
              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setModalEsperaAbierto(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`${styles.btn} ${styles.btnPrimary} ${styles.btnPaw}`}
                >
                  Registrarme
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL ADMIN: CREAR / EDITAR PERRITO ================= */}
      {modalPerroAdminAbierto && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalPerroAdminAbierto(false);
          }}
        >
          <div className={styles.modalCard}>
            <div className={styles.modalHeader}>
              <h3>
                {perroEditandoId !== null
                  ? "✏️ Editar ficha de perrito"
                  : "🐾 Subir nuevo perrito"}
              </h3>
              <button
                type="button"
                className={styles.closeModalBtn}
                onClick={() => setModalPerroAdminAbierto(false)}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>

            <form onSubmit={guardarPerroAdmin} className={styles.modalForm}>
              <div className={styles.field}>
                <label htmlFor="admin-perro-foto">
                  Fotografía {perroEditandoId === null ? "*" : "(opcional para cambiarla)"}
                </label>
                <input
                  id="admin-perro-foto"
                  type="file"
                  accept="image/*"
                  required={perroEditandoId === null && !adminPerroFoto}
                  onChange={manejarArchivoImagenAdmin}
                />
                {adminPerroFoto && (
                  <div className={styles.uploadPreview}>
                    <img
                      src={adminPerroFoto}
                      alt="Vista previa"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = crearImagenRespaldo(adminPerroNombre || "Foto");
                      }}
                    />
                  </div>
                )}
              </div>

              <div className={styles.formGrid}>
                <div className={styles.field}>
                  <label htmlFor="admin-perro-nombre">Nombre *</label>
                  <input
                    id="admin-perro-nombre"
                    type="text"
                    required
                    placeholder="Ej. Max"
                    value={adminPerroNombre}
                    onChange={(e) => setAdminPerroNombre(e.target.value)}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="admin-perro-estado">Estado *</label>
                  <select
                    id="admin-perro-estado"
                    value={adminPerroEstado}
                    onChange={(e) =>
                      setAdminPerroEstado(e.target.value as EstadoPerrito)
                    }
                  >
                    <option value="Disponible">Disponible</option>
                    <option value="En proceso">En proceso</option>
                    <option value="Adoptado">Adoptado</option>
                  </select>
                </div>
                <div className={styles.field}>
                  <label htmlFor="admin-perro-tamano">Tamaño *</label>
                  <select
                    id="admin-perro-tamano"
                    value={adminPerroTamano}
                    onChange={(e) =>
                      setAdminPerroTamano(e.target.value as Perrito["tamano"])
                    }
                  >
                    <option value="Chico">Chico</option>
                    <option value="Mediano">Mediano</option>
                    <option value="Grande">Grande</option>
                  </select>
                </div>
                <div className={styles.field}>
                  <label htmlFor="admin-perro-edad">Edad *</label>
                  <select
                    id="admin-perro-edad"
                    value={adminPerroEdad}
                    onChange={(e) =>
                      setAdminPerroEdad(e.target.value as Perrito["edad"])
                    }
                  >
                    <option value="Cachorro">Cachorro</option>
                    <option value="Adulto">Adulto</option>
                    <option value="Senior">Senior</option>
                  </select>
                </div>
              </div>

              <div className={styles.formGrid}>
                <div className={styles.field}>
                  <label htmlFor="admin-perro-genero">Género *</label>
                  <select
                    id="admin-perro-genero"
                    value={adminPerroGenero}
                    onChange={(e) =>
                      setAdminPerroGenero(e.target.value as Perrito["genero"])
                    }
                  >
                    <option value="Macho">Macho</option>
                    <option value="Hembra">Hembra</option>
                  </select>
                </div>
                <div className={styles.checkboxRow}>
                  <label>
                    <input
                      type="checkbox"
                      checked={adminPerroVacunado}
                      onChange={(e) => setAdminPerroVacunado(e.target.checked)}
                    />{" "}
                    Vacunado
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={adminPerroEsterilizado}
                      onChange={(e) => setAdminPerroEsterilizado(e.target.checked)}
                    />{" "}
                    Esterilizado
                  </label>
                </div>
              </div>

              <div className={styles.field}>
                <label htmlFor="admin-perro-desc">Descripción *</label>
                <textarea
                  id="admin-perro-desc"
                  rows={2}
                  required
                  placeholder="Personalidad, convivencia y cuidados..."
                  value={adminPerroDesc}
                  onChange={(e) => setAdminPerroDesc(e.target.value)}
                />
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setModalPerroAdminAbierto(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`${styles.btn} ${styles.btnPrimary} ${styles.btnPaw}`}
                >
                  {perroEditandoId !== null ? "Guardar cambios" : "Publicar perrito"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Partículas de pata negra al hacer clic */}
      {clickPaws.map((paw) => (
        <span
          key={paw.id}
          className={styles.clickPawBurst}
          style={{ left: `${paw.x}px`, top: `${paw.y}px` }}
          aria-hidden="true"
        >
          <svg width="26" height="26" viewBox="0 0 32 32">
            <g fill="#111111" stroke="#FFFFFF" strokeWidth="1.5">
              <ellipse cx="16" cy="21" rx="6.5" ry="5.2" />
              <circle cx="8.5" cy="14" r="2.8" />
              <circle cx="13.5" cy="10.5" r="2.8" />
              <circle cx="18.5" cy="10.5" r="2.8" />
              <circle cx="23.5" cy="14" r="2.8" />
            </g>
          </svg>
        </span>
      ))}

      {/* Toast */}
      <div
        className={`${styles.toast} ${toastMsg ? styles.show : ""}`}
        role="status"
        aria-live="polite"
      >
        {toastMsg}
      </div>
    </div>
  );
}