# Honeywell Galaxy

Controle y supervise una central de alarma **Honeywell Galaxy Dimension** (GD-48, GD-96, GD-264, GD-520) desde Gladys, en local, a través de su módulo Ethernet: modo de cada grupo, alarmas, estado de las zonas, armado y desarmado.

## Requisitos

- Una central Galaxy con **módulo Ethernet** (E080) conectado a su red, con una dirección IP fija.
- En la programación de la central (por su instalador o con el software RSS):
  - formato **SIA nivel 4** (el único nivel que acepta órdenes);
  - **cifrado desactivado** en el módulo Ethernet;
  - un usuario de tipo **«remoto»** con un código de 6 cifras;
  - si es necesario, la dirección IP de Gladys autorizada para el acceso SIA.
- Gladys se conecta al módulo por el **puerto TCP 10005**: no hay nada que abrir del lado de Gladys.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Honeywell Galaxy** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

En la pestaña **Configuración** de la integración:

| Campo                | Función                                                                                            |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| Dirección del módulo | Dirección IP del módulo Ethernet, p. ej. `192.168.1.50`.                                           |
| Puerto de control    | `10005` salvo cambio.                                                                              |
| Código remoto        | Código de 6 cifras del usuario «remoto».                                                           |
| Número de abonado    | Código de cliente de la central. Identifica los dispositivos en Gladys: no lo cambie después.      |
| Grupos               | Los grupos que mostrar: `1=Casa, 2=Garaje` o `A1, A2` (1 a 32, A1 a D8).                           |
| Zonas                | Las zonas que mostrar: `1001=Puerta:door, 1002=Pasillo`. Tipos: `motion`, `door`, `smoke`, `leak`. |
| Permitir el armado   | Desactivado por defecto: Gladys solo lee la central. Actívelo para armar y desarmar desde Gladys.  |
| Intervalo            | Frecuencia de lectura de la central (10 s por defecto).                                            |

Guarde y haga clic en **Probar la conexión**: el mensaje indica cuántos grupos están armados, o por qué ha fallado (módulo inaccesible, código rechazado…).

Después abra **Descubrimiento** para añadir los grupos y las zonas.

## Dispositivos

- **Grupo**: _Modo de armado_ (Desarmado, Armado, Armado parcial), modificable desde Gladys si el control está permitido, y _Alarma_ (1 durante una alarma).
- **Zona**: la detección (movimiento, apertura, humo o fuga según el tipo declarado; una apertura vale 1 cuando está cerrada), el _sabotaje_ y el _estado bruto_ de la zona (`closed`, `open`, `masked`, `fault`…).

Cada dispositivo lleva una insignia «local», o «inaccesible» cuando la central deja de responder.

## Escenas y paneles

**Disparadores**

- _Alarma Galaxy disparada_: un grupo entra en alarma (filtro: el grupo; variables: número y nombre del grupo).
- _Modo de armado Galaxy cambiado_: un grupo se arma, se arma parcialmente o se desarma, desde un teclado, un llavero o Gladys (filtros: grupo, nuevo modo; variables: nuevo modo, modo anterior, grupo).
- _Conexión con la central Galaxy cambiada_: la central deja de responder o vuelve a responder (variables: estado, motivo).

**Acciones** (el control debe estar permitido en la configuración)

- _Armar o desarmar la Galaxy_: armar, armado parcial, armado forzado, desarmar, rearmar la alarma o cancelar el armado, en un grupo o en todos. Salida: _aceptado por la central_.
- _Anular una zona Galaxy_: anula una zona para el próximo armado, o la restablece.
- _Leer la central Galaxy_: lee la central ahora y pasa a las acciones siguientes el número de grupos armados, grupos en alarma y zonas abiertas.

**Widget** _Alarma Galaxy_: contadores (grupos armados, alarmas, zonas abiertas), el estado de cada grupo y de la conexión y, si el control está permitido, los botones **Armar todo**, **Armado parcial**, **Desarmar todo** y **Rearmar alarmas** (con confirmación).

## Seguridad

El código remoto se guarda en la configuración de Gladys y nunca aparece en los registros. Mientras el control no esté permitido, la integración solo lee la central. Una vez permitido, cualquier usuario de Gladys puede armar o desarmar: resérvelo a una instalación de confianza.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-honeywell-galaxy/issues).
