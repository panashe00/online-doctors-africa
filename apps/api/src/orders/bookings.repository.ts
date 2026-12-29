import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma, type OrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BookingsRepository {
  constructor(private readonly db: PrismaService) {}

  async write<T>(actorId: string, key: string, fingerprint: string, action: (tx: Prisma.TransactionClient) => Promise<{ id: string; value: T }>) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify(['booking-command', actorId, key])}, 0))::text`;
      const prior = await tx.bookingWrite.findUnique({ where: { actorId_key: { actorId, key } } });
      if (prior) {
        if (prior.fingerprint !== fingerprint) throw new ConflictException('Idempotency key reused');
        return { id: prior.referenceId, value: undefined as T };
      }
      const result = await action(tx);
      await tx.bookingWrite.create({ data: { actorId, key, fingerprint, referenceId: result.id } });
      return result;
    });
  }

  async view(id: string) {
    return this.db.booking.findUnique({
      where: { id },
      include: { order: true, location: true, slot: true, events: { orderBy: { createdAt: 'asc' } } },
    });
  }

  async providerUser(profileId: string) {
    return this.db.providerProfile.findUnique({ where: { id: profileId }, select: { userId: true } });
  }

  async service(serviceId: string, providerId: string) {
    return this.db.providerService.findFirst({ where: { id: serviceId, profileId: providerId }, select: { minorUnits: true, currency: true } });
  }

  async create(tx: Prisma.TransactionClient, data: {
    patientId: string; providerId: string; kind: 'in_person' | 'home_visit'; slotId?: string;
    amount: bigint; currency: 'USD' | 'ZWG'; holdId?: string;
    address?: string; area?: string; latitude?: number; longitude?: number;
  }) {
    const order = await tx.order.create({
      data: { patientId: data.patientId, entityId: null, type: data.kind === 'in_person' ? 'in_person_booking' : 'home_visit', status: 'requested', amount: data.amount, currency: data.currency },
    });
    const booking = await tx.booking.create({
      data: {
        orderId: order.id, patientId: data.patientId, providerId: data.providerId, kind: data.kind,
        requestedSlotId: data.kind === 'in_person' ? data.slotId : null,
        status: 'requested', holdId: data.holdId,
      },
    });
    await tx.orderEvent.create({ data: { orderId: order.id, actorId: data.patientId, action: 'booking.requested', status: 'requested' } });
    await tx.bookingEvent.create({ data: { bookingId: booking.id, actorId: data.patientId, action: 'booking.requested', status: 'requested' } });
    if (data.kind === 'home_visit') {
      await tx.$executeRaw`INSERT INTO visit_locations (booking_id, exact_address, masked_area, location)
        VALUES (${booking.id}::uuid, ${data.address!}, ${data.area!}, ST_SetSRID(ST_MakePoint(${data.longitude!}, ${data.latitude!}), 4326)::geography)`;
    }
    return booking;
  }

  async event(tx: Prisma.TransactionClient, bookingId: string, actorId: string, action: string, status: string) {
    await tx.bookingEvent.create({ data: { bookingId, actorId, action, status } });
  }

  async updateStatus(tx: Prisma.TransactionClient, bookingId: string, orderId: string, actorId: string, current: string, status: OrderStatus, action: string, data: Prisma.BookingUncheckedUpdateInput = {}, orderStatus: OrderStatus = status) {
    const changed = await tx.booking.updateMany({ where: { id: bookingId, status: current }, data: { ...data, status } });
    if (changed.count !== 1) throw new ConflictException('Booking state changed');
    await tx.order.update({ where: { id: orderId }, data: { status: orderStatus } });
    await tx.orderEvent.create({ data: { orderId, actorId, action, status: orderStatus } });
    await this.event(tx, bookingId, actorId, action, status);
  }

  async reserveRequestedSlot(tx: Prisma.TransactionClient, bookingId: string, slotId: string) {
    try {
      const taken = await tx.booking.updateMany({ where: { id: bookingId, status: 'requested', slotId: null }, data: { slotId } });
      if (taken.count !== 1) throw new ConflictException('Booking is no longer available');
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      throw new ConflictException('Appointment slot is no longer available');
    }
  }

  async nearest(latitude: number, longitude: number, radiusMeters: number) {
    return this.db.$queryRaw<{ providerId: string; distanceMeters: number }[]>`
      WITH recent AS (
        SELECT DISTINCT ON (provider_id) provider_id, location
        FROM location_pings
        WHERE created_at > now() - interval '10 minutes'
        ORDER BY provider_id, created_at DESC
      )
      SELECT provider_id AS "providerId",
        ST_Distance(location, ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography) AS "distanceMeters"
      FROM recent
      JOIN provider_profiles ON provider_profiles.id = provider_id AND provider_profiles."providerTypeId" = 'nurse'
      WHERE ST_DWithin(location, ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography, ${radiusMeters})
      ORDER BY location <-> ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography
      LIMIT 50`;
  }

  async ping(bookingId: string | null, providerId: string, latitude: number, longitude: number) {
    await this.db.$executeRaw`INSERT INTO location_pings (booking_id, provider_id, location)
      VALUES (${bookingId}::uuid, ${providerId}::uuid, ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography)`;
  }
}
