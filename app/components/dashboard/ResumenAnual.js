// app/components/dashboard/ResumenAnual.js — resultado del año (ver ResumenPeriodo).
"use client";

import ResumenPeriodo from "./ResumenPeriodo";

export default function ResumenAnual({ tienda }) {
  return <ResumenPeriodo tienda={tienda} periodo="ano" />;
}
