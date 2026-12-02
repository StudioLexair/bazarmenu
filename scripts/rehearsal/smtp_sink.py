"""Minimal local SMTP sink (127.0.0.1 only) for the GoTrue rehearsal. Stores each message as a .eml file. No relay."""
import asyncio, sys, time, pathlib
OUT = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else str(pathlib.Path(__file__).resolve().parent / '.mail')); OUT.mkdir(parents=True, exist_ok=True)
PORT = int(sys.argv[1] if len(sys.argv) > 1 else 2525)

async def handle(reader, writer):
    async def send(line):
        writer.write((line + '\r\n').encode()); await writer.drain()
    await send('220 sink.local ESMTP')
    mail_from, rcpts = '', []
    while True:
        raw = await reader.readline()
        if not raw:
            break
        line = raw.decode(errors='replace').rstrip('\r\n'); cmd = line[:4].upper()
        if cmd in ('EHLO', 'HELO'):
            writer.write(b'250-sink.local\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n'); await writer.drain()
        elif cmd == 'AUTH':
            await send('235 2.7.0 accepted (sink, nothing stored)')
        elif cmd == 'MAIL':
            mail_from, rcpts = line[10:].strip(), []; await send('250 OK')
        elif cmd == 'RCPT':
            rcpts.append(line[8:].strip()); await send('250 OK')
        elif cmd == 'DATA':
            await send('354 end with .')
            data = []
            while True:
                l = (await reader.readline()).decode(errors='replace')
                if l.rstrip('\r\n') == '.':
                    break
                data.append(l[1:] if l.startswith('..') else l)
            (OUT / f'{time.time_ns()}.eml').write_text(f'X-Sink-From: {mail_from}\nX-Sink-To: {",".join(rcpts)}\n' + ''.join(data))
            await send('250 queued')
        elif cmd == 'QUIT':
            await send('221 bye'); break
        else:
            await send('250 OK')
    writer.close()

async def main():
    server = await asyncio.start_server(handle, '127.0.0.1', PORT)
    async with server:
        await server.serve_forever()
asyncio.run(main())
