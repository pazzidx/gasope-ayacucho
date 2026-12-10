"""Valida el CSV privado del SQL Editor y prepara los SQL de recuperación."""

import argparse
import csv
import json
from pathlib import Path
import re


FORMATO = "gasope-release-2-respaldo-parcial-v1"
TABLAS = {
    "public.profiles",
    "public.gas_stations",
    "public.fuel_prices",
    "public.price_confirmations",
    "public.flash_offers",
    "public.route_ads",
    "public.subscriptions",
}


def leer_respaldo(archivo):
    csv.field_size_limit(32 * 1024 * 1024)
    with archivo.open(encoding="utf-8-sig", newline="") as origen:
        lector = csv.DictReader(origen)
        if lector.fieldnames != ["firma_estructura", "estructura", "firma_datos", "datos"]:
            raise ValueError("El CSV debe contener los dos paquetes y sus firmas.")
        fila = next(lector, None)
        if not fila or next(lector, None):
            raise ValueError("El CSV debe tener una sola fila de respaldo.")

    estructura = json.loads(fila["estructura"])
    contenido = json.loads(fila["datos"])
    for campo, paquete in (("estructura", estructura), ("datos", contenido)):
        firma = fila[f"firma_{campo}"]
        if not firma or not re.fullmatch(r"[0-9a-f]{32}", firma):
            raise ValueError("Firma ausente o inválida.")
        if paquete.get("formato") != FORMATO or paquete.get("antes_de_r2") is not True:
            raise ValueError("Se requiere una captura anterior a las migraciones R2.")
    if any(estructura.get(key) != contenido.get(key) for key in ("fecha", "base", "conteos")):
        raise ValueError("Los paquetes no corresponden a la misma captura.")

    datos = contenido.get("datos", {})
    conteos = estructura.get("conteos", {})
    if set(datos) != TABLAS or set(conteos) != TABLAS or any(
        not isinstance(datos[tabla], list) or conteos[tabla] != len(datos[tabla])
        for tabla in TABLAS
    ):
        raise ValueError("El volumen de datos no coincide con el manifiesto.")
    if len(estructura.get("funciones", {})) != 4 or not all(
        isinstance(estructura.get(campo), list)
        for campo in ("politicas", "permisos", "triggers")
    ):
        raise ValueError("Faltan metadatos de recuperación.")
    return fila, conteos


def delimitador(payload, delimiter):
    while delimiter in payload:
        delimiter = delimiter[:-1] + "_$"
    return delimiter


def literal(payload):
    marca = delimitador(payload, "$gasope_snapshot$")
    return f"{marca}{payload}{marca}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    parser.add_argument("salida", type=Path, help="Carpeta privada nueva, fuera del repositorio")
    opciones = parser.parse_args()
    try:
        respaldo, conteos = leer_respaldo(opciones.csv)
        plantillas = Path(__file__).resolve().parent
        salida = opciones.salida.resolve()
        if salida.is_relative_to(plantillas.parent):
            raise ValueError("Guarda los SQL recuperables fuera del repositorio.")
        salida.mkdir(parents=True, exist_ok=False)
        for plantilla, destino, campo, marca in (
            ("release-2-rollback-dashboard.sql", "01-revertir-estructuras.sql", "estructura", "$gasope_rollback$"),
            ("release-2-restore-data.sql", "02-recuperar-registros.sql", "datos", "$gasope_restore$"),
        ):
            sql = (plantillas / plantilla).read_text(encoding="utf-8")
            sql = sql.replace(marca, delimitador(respaldo[campo], marca))
            sql = sql.replace("__RESPALDO_FIRMA__", literal(respaldo[f"firma_{campo}"]))
            sql = sql.replace("__RESPALDO_JSON__", literal(respaldo[campo]))
            (salida / destino).write_text(sql, encoding="utf-8")
    except (OSError, ValueError, TypeError, AttributeError, KeyError) as error:
        parser.exit(1, f"No se pudo preparar la recuperacion ({type(error).__name__}).\n")
    for tabla, total in sorted(conteos.items()):
        print(f"{tabla}: {total}")


if __name__ == "__main__":
    main()
