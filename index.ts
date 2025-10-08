// supabase/functions/send-push-notification/index.ts

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
// Importa la biblioteca web-push compatible con Deno a través de esm.sh
import webpush from 'https://esm.sh/web-push@3.6.7';

// Define la interfaz para las VAPID keys para mayor seguridad de tipos
interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

serve(async (req) => {
  // 1. Extraer los datos del payload de la petición (del webhook)
  const { record } = await req.json();

  // 2. Crear un cliente de Supabase con permisos de administrador
  const supabaseAdmin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  // 3. Obtener el perfil y la suscripción push del barbero desde la base de datos
  const { data: barber, error } = await supabaseAdmin
    .from('barbers')
    .select('push_subscription')
    .eq('id', record.barber_id) // 'record' contiene la nueva fila de la cita
    .single();

  // Si hay un error, el barbero no existe o no tiene una suscripción, termina la ejecución.
  if (error || !barber || !barber.push_subscription) {
    console.error('Error: Barbero no encontrado o sin suscripción push.', error);
    return new Response(JSON.stringify({ error: 'Barber not found or no subscription' }), {
      headers: { 'Content-Type': 'application/json' },
      status: 404,
    });
  }

  // 4. Preparar el contenido de la notificación
  const subscription = barber.push_subscription; // El objeto de suscripción guardado en la BD
  const payload = JSON.stringify({
    title: '¡Nueva Cita Programada! 📅',
    body: `Un cliente ha reservado el servicio: ${record.service_name}.`,
    url: '/', // URL a la que se redirigirá al hacer clic (puedes cambiarla)
  });

  // 5. Configurar las VAPID Keys desde las variables de entorno
  const vapidKeys: VapidKeys = {
    publicKey: Deno.env.get('VAPID_PUBLIC_KEY') ?? '',
    privateKey: Deno.env.get('VAPID_PRIVATE_KEY') ?? '',
  };

  // La biblioteca requiere que las VAPID keys se configuren antes de usarlas
  webpush.setVapidDetails(
    'mailto:example@example.com', // Un email de contacto
    vapidKeys.publicKey,
    vapidKeys.privateKey
  );

  // 6. Enviar la notificación
  try {
    // La función ahora se llama 'sendNotification' y recibe los argumentos así
    await webpush.sendNotification(subscription, payload);

    return new Response(JSON.stringify({ success: true }), {
      headers: { 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (e) {
    console.error('Error al enviar la notificación push:', e);
    // Si la suscripción ha expirado, el error lo indicará aquí
    return new Response(JSON.stringify({ error: e.message }), {
      headers: { 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
