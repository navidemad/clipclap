import { type Ordre, Service } from './service.ts';

const port = process.parentPort;
const service = new Service(process.argv[2], (m) => port.postMessage(m));
port.on('message', ({ data }: { data: Ordre | { fin: true } }) => {
  if ('fin' in data) {
    service.fermer();
    process.exit(0);
  }
  service.recevoir(data);
});
