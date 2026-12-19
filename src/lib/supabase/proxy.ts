import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { supabaseEnv } from "./env";

/** Rutas que no exigen sesión. Todo lo demás es privado. */
const RUTAS_PUBLICAS = ["/", "/login", "/auth", "/ejemplos"];

function esPublica(pathname: string) {
  return RUTAS_PUBLICAS.some((r) =>
    r === "/" ? pathname === "/" : pathname === r || pathname.startsWith(`${r}/`),
  );
}

/**
 * Refresca la sesión de Supabase en cada request y protege las rutas privadas.
 * Se llama desde src/proxy.ts.
 */
export async function actualizarSesion(request: NextRequest) {
  const { url, key } = supabaseEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // No pongas código entre createServerClient y getClaims(): puede cerrar
  // sesiones al azar. getClaims() valida el JWT; getSession() no lo hace.
  const { data } = await supabase.auth.getClaims();
  const conSesion = Boolean(data?.claims);
  const { pathname } = request.nextUrl;

  if (!conSesion && !esPublica(pathname)) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/login";
    return NextResponse.redirect(destino);
  }

  if (conSesion && pathname === "/login") {
    const destino = request.nextUrl.clone();
    destino.pathname = "/inicio";
    return NextResponse.redirect(destino);
  }

  return response;
}
