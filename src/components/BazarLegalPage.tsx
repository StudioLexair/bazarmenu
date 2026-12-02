import { Link } from 'react-router-dom';
import { BazarFooter, BazarSubHeader, useBazarHead } from './BazarChrome';
import { bazarPath } from '../lib/bazarHost';
import { BAZAR_PRIVACY_VERSION, BAZAR_TERMS_VERSION } from '../lib/bazar';

export function BazarLegalPage({ privacy = false }: { privacy?: boolean }) {
  const title = privacy ? 'Privacidad' : 'Condiciones del servicio';
  useBazarHead(`${title} · Bazar`);
  return (
    <div className="bazar-market">
      <BazarSubHeader title="Bazar" subtitle={title} />
      <main className="container" style={{ maxWidth: 840, padding: '40px 20px', lineHeight: 1.8 }}>
        <h1>{title}</h1>
        <p className="bazar-muted-note" id="bz-legal-version">
          Versión {privacy ? BAZAR_PRIVACY_VERSION : BAZAR_TERMS_VERSION}. Al registrarte o crear un negocio aceptas la versión vigente;
          guardamos la versión aceptada y la fecha.
        </p>
        {privacy ? <>
          <h2>Datos de tu cuenta y catálogo</h2>
          <p>Bazar utiliza tu correo y los datos que introduces para autenticarte, gestionar tu negocio y registrar pedidos y movimientos de tokens. La información publicada en tu vitrina es visible para sus visitantes; no publiques datos que deban permanecer privados.</p>
          <h2>Registro y prevención de abusos</h2>
          <p>Para crear una cuenta enviamos un enlace de verificación a tu correo; sin verificarlo no se crea ningún negocio. Para limitar registros automatizados guardamos, durante un máximo de 7 días, una huella cifrada (no reversible) de la dirección IP y del correo de cada intento. También guardamos qué versión de las condiciones y de esta política aceptaste y cuándo.</p>
          <h2>Servicios conectados</h2>
          <p>La autenticación y los datos se procesan con Supabase y la web se sirve mediante Cloudflare. Los pedidos enviados por WhatsApp pasan a ese servicio al abrir su enlace. Una API de inteligencia artificial externa es opcional: si la conectas, recibirá el nombre de tu tienda y la instrucción enviada.</p>
          <h2>Claves y acceso</h2>
          <p>La configuración de la API externa se almacena separada del catálogo público, con acceso restringido al propietario y la administración. No compartas contraseñas ni claves en productos, imágenes o descripciones.</p>
          <p>Para solicitar ayuda con tus datos o tu cuenta, contacta con soporte desde <Link to={bazarPath('/ayuda')}>la guía de Bazar</Link>.</p>
        </> : <>
          <h2>Tu negocio y tus pedidos</h2>
          <p>El comerciante es responsable del contenido, existencias, precios y cumplimiento de los pedidos de su vitrina. Bazar facilita el catálogo y el contacto directo; no cobra comisiones por venta.</p>
          <h2>Billeteras acumulativas</h2>
          <p>BAZR mantiene la publicación del negocio a razón de 100 BAZR por día. BAZ permite usar herramientas y Modo Agente. Al acreditar BAZR recibes 10 BAZ por cada BAZR. Los saldos se acumulan; BAZ no caduca.</p>
          <p>El bono de bienvenida es de 700 BAZR y 7,000 BAZ y se entrega una sola vez por cuenta, con el primer negocio creado tras verificar el correo. Cada cuenta puede tener hasta 3 negocios. Con saldo de permanencia agotado, la publicación puede quedar pausada. Consulta tus saldos, referencias y movimientos en el panel.</p>
          <h2>Modo Agente</h2>
          <p>El Modo Agente analiza tu instrucción y te muestra una propuesta con los cambios concretos y su coste en BAZ. Escribir una instrucción o pulsar una acción rápida no cambia nada ni descuenta BAZ: el cambio solo se aplica, y el coste solo se descuenta, cuando apruebas esa propuesta. Si la operación falla, no se aplica nada ni se cobra. Si tu tienda cambió desde que se generó la propuesta, se rechaza y debes pedir una nueva. Un cambio aprobado puede deshacerse una vez durante 7 días; deshacerlo no devuelve los BAZ consumidos.</p>
          <p>Una API externa es opcional, solo aporta sugerencias de texto y sus cargos dependen de ese proveedor.</p>
          <h2>Soporte</h2>
          <p>Las acreditaciones y sus referencias se consultan en la billetera. Si detectas un error, conserva la referencia y comunícalo a soporte desde <Link to={bazarPath('/ayuda')}>Ayuda</Link>.</p>
        </>}
        <p><Link to={privacy ? '/condiciones' : '/privacidad'}>{privacy ? 'Condiciones del servicio' : 'Privacidad'}</Link></p>
      </main>
      <BazarFooter showAds={false} />
    </div>
  );
}
