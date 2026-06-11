import Link from "next/link";

export default function Home() {
  return (
    <main className="wrap">
      <h1>MovilidadApp</h1>
      <p className="muted">
        Estudios de impacto vial: aforos en campo, indicadores calculados,
        planimetría automática y documento técnico listo para trámite.
      </p>
      <div className="cards">
        <Link className="bigcard" href="/captura">
          <h2>Panel del estudio →</h2>
          <p>Captura de proyecto y aforos, resultados, diagrama de flujos,
            plano OSM y generación del Word.</p>
        </Link>
        <div className="bigcard off">
          <h2>Modo mipyme (próximamente)</h2>
          <p>Asistente guiado para negocios que necesitan un pre-estudio
            accesible, con revisión de experto opcional.</p>
        </div>
      </div>
    </main>
  );
}
