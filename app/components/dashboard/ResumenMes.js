// app/components/dashboard/ResumenMes.js — resultado del mes (ver ResumenPeriodo).
"use client";

import ResumenPeriodo from "./ResumenPeriodo";

export default function ResumenMes({ tienda }) {
  return <ResumenPeriodo tienda={tienda} periodo="mes" />;
}
