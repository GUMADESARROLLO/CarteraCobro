/**
 * Seeder de carga para la tabla `solicitudes`: inserta N solicitudes ficticias para probar
 * el rendimiento de la app (listado, filtros, paginación, exportación).
 *
 *   npm run seed:carga                 # 50 000 registros (por defecto)
 *   npm run seed:carga -- 100000       # otra cantidad
 *   npm run seed:carga -- --limpiar    # borra solo los registros de carga
 *
 * Todos los registros llevan el código `CARGA-000001`, `CARGA-000002`, … para poder borrarlos
 * sin tocar datos reales. Los datos son deterministas (misma semilla → mismos registros).
 */
import mysql from 'mysql2/promise';

const PREFIJO = 'CARGA-';
const LOTE = 1000;

const args = process.argv.slice(2);
const limpiar = args.includes('--limpiar');
const total = Number(args.find((a) => /^\d+$/.test(a)) ?? 50_000);

// Rutas reales de la tabla de recibos, para que el filtro por vendedor tenga sentido
const RUTAS = ['F03', 'F04', 'F05', 'F06', 'F07', 'F08', 'F09', 'F10', 'F11', 'F13', 'F14', 'F20', 'F22', 'F25', 'F28'];
const NOMBRES = ['FARMACIA', 'DISTRIBUIDORA', 'CLÍNICA', 'BOTICA', 'FARMACIA POPULAR', 'CENTRO MÉDICO', 'HOSPITAL PRIVADO'];
const APELLIDOS = ['SAN JOSÉ', 'LA ESPERANZA', 'SANTA FE', 'EL CARMEN', 'MARÍA AUXILIADORA', 'SAN MIGUEL', 'LA FAMILIA',
  'CRISTO REY', 'SAN RAFAEL', 'EL BUEN PASTOR', 'SANTA LUCÍA', 'LA PROVIDENCIA', 'SAN PABLO', 'NUEVA VIDA', 'EL ROSARIO'];
// motivo = por qué el vendedor pide el incremento; resolucion = lo que decide Cartera al aprobar o rechazar
const MOTIVOS_SOLICITUD = [
  'Pedido grande por temporada alta; el límite actual no alcanza para cubrirlo.',
  'Cliente abrió una nueva sucursal y necesita surtir inventario inicial.',
  'Compra de productos de alta rotación con descuento por volumen.',
  'Cliente al día en sus pagos que solicita ampliar su línea de crédito.',
  'Pedido especial para licitación pública de medicamentos.',
  'Reposición de inventario tras campaña de salud en la zona.',
  'Cliente frecuente con crecimiento sostenido en compras mensuales.',
  'Pedido consolidado de varias farmacias de la misma cadena.',
];
const RESOLUCIONES_RECHAZO = ['Crédito excede el límite permitido', 'Saldo vencido pendiente de pago', 'Documentación incompleta',
  'Cliente con historial de mora', 'Sin garantías suficientes'];
const RESOLUCIONES_APROBADO = ['Aprobado por gerencia de cartera', 'Aprobado con límite temporal', 'Aprobado, cliente al día'];

// PRNG determinista (mulberry32)
function prng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = prng(20261204);
const pick = <T,>(arr: T[]) => arr[Math.floor(rnd() * arr.length)];
const entre = (min: number, max: number) => min + rnd() * (max - min);
const redondear = (n: number) => Math.round(n * 100) / 100;

function fechaAleatoria(hoy: Date): string {
  // Últimos 365 días, con más peso en los meses recientes
  const dias = Math.floor(Math.pow(rnd(), 1.6) * 365);
  const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - dias,
    7 + Math.floor(rnd() * 11), Math.floor(rnd() * 60), Math.floor(rnd() * 60));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function fila(i: number, hoy: Date) {
  const codCliente = String(1 + Math.floor(rnd() * 6000)).padStart(5, '0');
  const limite = pick([3000, 5000, 6000, 8000, 10000, 12000, 15000, 20000, 30000]);
  const saldo = redondear(entre(0, limite * 0.95));
  const disponible = redondear(limite - saldo);
  const monto = redondear(entre(300, limite * 0.8));
  const r = rnd();
  const estado = r < 0.3 ? 'Pendiente' : r < 0.78 ? 'Aprobado' : 'Rechazado';
  const motivo = pick(MOTIVOS_SOLICITUD);
  const resolucion = estado === 'Aprobado' ? pick(RESOLUCIONES_APROBADO) : estado === 'Rechazado' ? pick(RESOLUCIONES_RECHAZO) : null;
  return [
    `${PREFIJO}${String(i).padStart(6, '0')}`,
    pick(RUTAS),
    `${codCliente} - ${pick(NOMBRES)} ${pick(APELLIDOS)}`,
    codCliente,
    monto,
    fechaAleatoria(hoy),
    estado,
    motivo,
    resolucion,
    saldo,
    limite,
    disponible,
  ];
}

async function main() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'cartera_cobro',
    connectionLimit: 4,
  });

  try {
    if (limpiar) {
      const [res] = await pool.execute<mysql.ResultSetHeader>(`DELETE FROM solicitudes WHERE codigo LIKE ?`, [`${PREFIJO}%`]);
      console.log(`Registros de carga eliminados: ${res.affectedRows}`);
      return;
    }

    const [[{ existentes }]] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT COUNT(*) AS existentes FROM solicitudes WHERE codigo LIKE ?`, [`${PREFIJO}%`]
    );
    if (Number(existentes) > 0) {
      console.log(`Ya hay ${existentes} registros de carga. Ejecuta "npm run seed:carga -- --limpiar" antes de volver a sembrar.`);
      return;
    }

    const hoy = new Date();
    const inicio = Date.now();
    for (let desde = 1; desde <= total; desde += LOTE) {
      const hasta = Math.min(desde + LOTE - 1, total);
      const filas = [];
      for (let i = desde; i <= hasta; i++) filas.push(fila(i, hoy));
      await pool.query(
        `INSERT INTO solicitudes (codigo, ruta, cliente, cod_cliente, monto, fecha, estado, motivo, resolucion,
           saldo_actual, limite_actual, disponible_actual) VALUES ?`,
        [filas]
      );
      process.stdout.write(`\r${hasta.toLocaleString('es-NI')} / ${total.toLocaleString('es-NI')}`);
    }
    console.log(`\nListo: ${total.toLocaleString('es-NI')} solicitudes en ${((Date.now() - inicio) / 1000).toFixed(1)} s`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('\nError en el seeder de carga:', err);
  process.exit(1);
});
