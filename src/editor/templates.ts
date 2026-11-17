// Plantillas de demostración locales: identificadores y rutas estables, sin cuentas ni datos de clientes.
import { DOC_VERSION, makeObject, type BloqueObj, type CatalogDoc, type CatalogObj, type Page, type ProductoObj, type TextoObj, type ImagenObj, type CuadriculaObj, type DetalleObj, type FaqListObj, type HorarioObj, type CarritoObj } from './catalogModel';

type Template = { slug: string; category: string; name: string; headline: string; description: string; image: string; accent: string; background: string; products: [string, number, string][] };
export const TEMPLATES: Template[] = [
 {slug:'reposteria',category:'Repostería',name:'Dulce Atelier',headline:'Momentos que saben a celebración',description:'Pasteles hechos para compartir y celebrar cada ocasión.',image:'reposteria',accent:'#a63d5a',background:'#fff7f6',products:[['Pastel de fresa · pequeño',1800,'Ideal para una celebración íntima.'],['Pastel de fresa · mediano',2600,'Para compartir con los tuyos.'],['Pastel de fresa · grande',3500,'Para una mesa llena de invitados.']]},
 {slug:'unas',category:'Uñas',name:'Studio Manicura',headline:'Un detalle que habla de ti',description:'Inspiración para manicuras y cuidado de tus manos.',image:'unas',accent:'#a64070',background:'#fff7fb',products:[['Manicura clásica',900,'Un acabado limpio y elegante.'],['Manicura con diseño',1300,'Un toque especial para tus manos.'],['Manicura premium',1700,'Cuidado y detalle para una ocasión especial.']]},
 {slug:'electrodomesticos',category:'Electrodomésticos',name:'Casa práctica',headline:'Ideas para hacer tu día más fácil',description:'Pequeños electrodomésticos para una cocina práctica.',image:'electrodomesticos',accent:'#126b83',background:'#f2fbfb',products:[['Licuadora compacta',6500,'Una opción práctica para cada día.'],['Licuadora familiar',8900,'Capacidad para compartir.'],['Licuadora premium',11900,'Un toque moderno para tu cocina.']]},
 {slug:'tienda-ropa',category:'Tienda de ropa',name:'Lino & Estilo',headline:'Viste tu esencia, cada día',description:'Prendas versátiles para combinar a tu manera.',image:'ropa',accent:'#785039',background:'#faf6ef',products:[['Camisa de lino · clásica',2200,'Un básico ligero de estilo atemporal.'],['Camisa de lino · relajada',2600,'Comodidad para todos los días.'],['Camisa de lino · premium',3100,'Un acabado cuidado y versátil.']]},
 {slug:'tienda-zapatos',category:'Tienda de zapatos',name:'Paso Urbano',headline:'Cada paso cuenta',description:'Calzado versátil para acompañarte a todas partes.',image:'zapatos',accent:'#345b63',background:'#f3f8f6',products:[['Tenis blancos · clásico',3600,'Un estilo fácil de combinar.'],['Tenis blancos · confort',4200,'Diseñados para el día a día.'],['Tenis blancos · premium',4900,'Un toque contemporáneo para tu look.']]},
 {slug:'tienda-dulces',category:'Tienda de dulces',name:'Dulce Capricho',headline:'Un pequeño regalo para el día',description:'Chocolates y detalles dulces para regalar o disfrutar.',image:'dulces',accent:'#864d36',background:'#fff8f1',products:[['Caja de bombones · pequeña',900,'Una selección para regalar.'],['Caja de bombones · mediana',1500,'Un detalle para compartir.'],['Caja de bombones · grande',2200,'Más dulzura para celebrar.']]},
 {slug:'barberia',category:'Barbería',name:'Corte & Estilo',headline:'Tu estilo, en buenas manos',description:'Servicios de barbería pensados para verte y sentirte bien.',image:'barberia',accent:'#79522f',background:'#f7f4ee',products:[['Corte clásico',800,'Estilo y acabado a tu medida.'],['Corte y barba',1200,'Un cuidado completo en una visita.'],['Servicio premium',1600,'Tiempo extra para cada detalle.']]},
 {slug:'restaurante',category:'Restaurante',name:'Mesa de Casa',headline:'Buen sabor, buenos momentos',description:'Platos para compartir alrededor de la mesa.',image:'restaurante',accent:'#9b472d',background:'#fff8ef',products:[['Pollo asado · individual',1500,'Una porción para disfrutar.'],['Pollo asado · para dos',2600,'Una mesa para compartir.'],['Pollo asado · familiar',4200,'Una opción para reunir a todos.']]},
 {slug:'floristeria',category:'Floristería',name:'Flor de Día',headline:'Flores para decirlo todo',description:'Ramos para celebrar, agradecer o sorprender.',image:'floristeria',accent:'#85505a',background:'#fdf8f6',products:[['Ramo delicado · pequeño',1500,'Un detalle lleno de encanto.'],['Ramo delicado · mediano',2300,'Para sorprender a alguien especial.'],['Ramo delicado · grande',3400,'Un regalo para recordar.']]},
 {slug:'joyeria',category:'Joyería',name:'Luz Joyería',headline:'Pequeños detalles, grandes momentos',description:'Piezas delicadas para llevar todos los días.',image:'joyeria',accent:'#796136',background:'#fbf9f2',products:[['Joya delicada · sencilla',1600,'Un detalle elegante y discreto.'],['Joya delicada · especial',2400,'Para una ocasión especial.'],['Joya delicada · premium',3200,'Un detalle para regalar.']]},
 {slug:'ferreteria',category:'Ferretería',name:'Punto Herramienta',headline:'Herramientas para tus proyectos',description:'Soluciones prácticas para trabajar con confianza.',image:'ferreteria',accent:'#9b5c18',background:'#faf7f0',products:[['Taladro inalámbrico · básico',7500,'Una opción para proyectos en casa.'],['Taladro inalámbrico · estándar',9800,'Para trabajos de cada día.'],['Taladro inalámbrico · profesional',14500,'Una opción para proyectos exigentes.']]},
 {slug:'cosmetica',category:'Cosmética',name:'Ritual Natural',headline:'Un momento para cuidarte',description:'Inspiración para una rutina de cuidado personal.',image:'cosmetica',accent:'#4f6b55',background:'#f4f8f2',products:[['Sérum facial · esencial',1200,'Un paso para tu rutina diaria.'],['Sérum facial · cuidado',1600,'Un detalle para tu cuidado personal.'],['Sérum facial · premium',2100,'Una opción para completar tu rutina.']]},
];
export function findTemplate(slug: string): Template | undefined { return TEMPLATES.find((t) => t.slug === slug); }

/** Cada llamada crea una copia independiente; los IDs estables permiten enlaces a productos de ejemplo. */
export function templateDoc(slug: string): CatalogDoc | null {
 const t = findTemplate(slug); if (!t) return null;
 const obj = <T extends CatalogObj>(type: T['type'], id: string, patch: Partial<T>): T => ({ ...makeObject(type), id, ...patch } as T);
 const homeId='inicio', detailId='detalle'; const image=`/plantillas/${t.image}.jpg`;
 const marquee=obj<BloqueObj>('bloque','cinta',{kind:'marquesina',x:70,y:16,w:1060,h:44,titulo:`${t.category} · Pedidos directos por WhatsApp · Ejemplo editable`,texto:'',bg:t.accent,color:'#ffffff',accent:t.accent});
 const brand=obj<TextoObj>('texto','marca',{x:70,y:76,w:630,h:55,text:t.name,font:'sans',size:25,color:t.accent});
 const title=obj<TextoObj>('texto','titulo',{x:70,y:146,w:630,h:195,text:t.headline,font:'serif',size:52,color:'#20201e'});
 const intro=obj<TextoObj>('texto','intro',{x:70,y:355,w:580,h:85,text:t.description,size:26,bold:false,color:'#585750'});
 const hero=obj<ImagenObj>('imagen','portada',{x:760,y:86,w:370,h:340,src:image,fit:'cover',radius:24});
 const section=obj<TextoObj>('texto','coleccion',{x:70,y:470,w:950,h:65,text:'Descubre la colección',font:'serif',size:44,color:'#20201e'});
 const products=t.products.map(([name,price,note],i)=>obj<ProductoObj>('producto',`producto-${i+1}`,{
   x:70+i*350,
   y:565,
   w:320,
   h:455,
   name,
   price,
   previousPrice: i === 1 ? Math.round(price * 1.18) : undefined,
   badge: i === 1 ? 'oferta' : i === 2 ? 'nuevo' : undefined,
   currency:'CUP',
   note:`${note} Imagen ilustrativa.`,
   image,
   accent:t.accent,
   bg:'#ffffff',
   color:'#20201e',
   category:t.category,
 }));
 const grid=obj<CuadriculaObj>('cuadricula','cuadricula',{x:70,y:565,w:1060,h:535,columns:3});
 const perks=obj<BloqueObj>('bloque','ventajas',{kind:'beneficios',x:70,y:1135,w:515,h:300,titulo:'Por qué elegirnos',texto:'Catálogo interactivo en cualquier móvil\nPedidos claros con carrito directo\nPersonalizable con tu marca y precios',bg:'#ffffff',color:'#20201e',accent:t.accent});
 const schedule=obj<HorarioObj>('horario','horario',{x:615,y:1135,w:515,h:300,title:'Horario de atención',timeZone:'America/Havana',bg:'#ffffff',color:'#20201e',accent:t.accent});
 const faq=obj<FaqListObj>('faq_lista','preguntas',{x:70,y:1470,w:1060,h:280,title:'Antes de elegir',bg:'#ffffff',color:'#20201e',accent:t.accent,items:[{question:'¿Cómo personalizo esta plantilla?',answer:'Abre Usar esta plantilla y cambia los textos, imágenes, precios y datos por los de tu negocio.'},{question:'¿Son reales estos productos y precios?',answer:'No. Este catálogo es una demostración; las imágenes y los precios son ilustrativos.'}]});
 const cart=obj<CarritoObj>('carrito','carrito',{x:1040,y:1670,bg:t.accent});
 const detail=obj<DetalleObj>('detalle','ficha',{accent:t.accent});
 const home:Page={id:homeId,name:'Inicio',slug:'inicio',bg:t.background,height:1810,transition:'fundido',productFilters:true,objects:[marquee,brand,title,intro,hero,section,grid,...products,perks,schedule,faq,cart]};
 const detailPage:Page={id:detailId,name:'Ficha de producto',slug:'ficha',bg:'#ffffff',height:900,transition:'fundido',objects:[detail,{...cart,id:'carrito-ficha',y:780}]};
 return {v:DOC_VERSION,name:t.name,whatsapp:'',homeId,pages:[home,detailPage]};
}
