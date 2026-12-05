import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';

const MAX_RECEIPT_SIZE = 10 * 1024 * 1024;

const RECEIPT_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const DRIVER_DOCUMENT_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const TRIP_ODOMETER_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const TRIP_UPDATE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

@Injectable()
export class S3StorageService {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(config: ConfigService) {
    this.bucket = config.getOrThrow<string>('S3_BUCKET');

    this.client = new S3Client({
      endpoint: config.getOrThrow<string>('S3_ENDPOINT'),
      region: config.getOrThrow<string>('S3_REGION'),
      forcePathStyle: config.get<string>('S3_FORCE_PATH_STYLE') === 'true',
      credentials: {
        accessKeyId: config.getOrThrow<string>('S3_ACCESS_KEY_ID'),
        secretAccessKey: config.getOrThrow<string>('S3_SECRET_ACCESS_KEY'),
      },
    });
  }

  async createReceiptUploadUrl(
    userId: string,
    tripId: string,
    contentType: string,
    sizeBytes: number,
  ) {
    const extension = RECEIPT_TYPES[contentType];

    if (!extension) {
      throw new BadRequestException('Unsupported receipt file type');
    }

    if (
      !Number.isInteger(sizeBytes) ||
      sizeBytes < 1 ||
      sizeBytes > MAX_RECEIPT_SIZE
    ) {
      throw new BadRequestException('Receipt must be between 1 byte and 10 MB');
    }

    const key = `receipts/${userId}/${tripId}/${randomUUID()}.${extension}`;

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
      ContentLength: sizeBytes,
    });

    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: 300,
    });

    return {
      uploadUrl,
      receiptKey: key,
      expiresIn: 300,
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(sizeBytes),
      },
    };
  }

  async assertReceiptObject(
    key: string,
    userId: string,
    tripId: string,
  ): Promise<void> {
    const prefix = `receipts/${userId}/${tripId}/`;

    if (!key.startsWith(prefix) || key.includes('..')) {
      throw new BadRequestException('Invalid receipt reference');
    }

    let object;

    try {
      object = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
    } catch {
      throw new NotFoundException('Uploaded receipt was not found');
    }

    if (
      !object.ContentLength ||
      object.ContentLength < 1 ||
      object.ContentLength > MAX_RECEIPT_SIZE
    ) {
      throw new BadRequestException('Receipt file size is invalid');
    }

    if (!object.ContentType || !RECEIPT_TYPES[object.ContentType]) {
      throw new BadRequestException('Receipt file type is invalid');
    }
  }

  async createReceiptDownloadUrl(key: string): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });

    return getSignedUrl(this.client, command, {
      expiresIn: 300,
    });
  }

  async createTripOdometerUploadUrl(
    userId: string,
    tripId: string,
    phase: 'start' | 'end',
    contentType: string,
    sizeBytes: number,
  ) {
    const extension = TRIP_ODOMETER_TYPES[contentType];

    if (!extension) {
      throw new BadRequestException(
        'Odometer photos must be JPEG, PNG or WebP',
      );
    }

    if (
      !Number.isInteger(sizeBytes) ||
      sizeBytes < 1 ||
      sizeBytes > MAX_RECEIPT_SIZE
    ) {
      throw new BadRequestException('Photo must be between 1 byte and 10 MB');
    }

    const key = `trip-odometers/${userId}/${tripId}/${phase}-${randomUUID()}.${extension}`;
    const uploadUrl = await getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
        ContentLength: sizeBytes,
      }),
      { expiresIn: 300 },
    );

    return {
      uploadUrl,
      storageKey: key,
      expiresIn: 300,
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(sizeBytes),
      },
    };
  }

  async assertTripOdometerObject(
    key: string,
    userId: string,
    tripId: string,
    phase: 'start' | 'end',
  ): Promise<void> {
    const prefix = `trip-odometers/${userId}/${tripId}/${phase}-`;

    if (!key.startsWith(prefix) || key.includes('..')) {
      throw new BadRequestException('Invalid odometer photo reference');
    }

    let object;
    try {
      object = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    } catch {
      throw new NotFoundException('Uploaded odometer photo was not found');
    }

    if (
      !object.ContentLength ||
      object.ContentLength < 1 ||
      object.ContentLength > MAX_RECEIPT_SIZE ||
      !object.ContentType ||
      !TRIP_ODOMETER_TYPES[object.ContentType]
    ) {
      throw new BadRequestException('Uploaded odometer photo is invalid');
    }
  }

  async createTripOdometerDownloadUrl(key: string): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn: 300 },
    );
  }

  async createTripUpdateUploadUrl(
    userId: string,
    tripId: string,
    contentType: string,
    sizeBytes: number,
  ) {
    const extension = TRIP_UPDATE_TYPES[contentType];
    if (!extension) {
      throw new BadRequestException(
        'Trip update photos must be JPEG, PNG or WebP',
      );
    }
    if (
      !Number.isInteger(sizeBytes) ||
      sizeBytes < 1 ||
      sizeBytes > MAX_RECEIPT_SIZE
    ) {
      throw new BadRequestException('Photo must be between 1 byte and 10 MB');
    }

    const key = `trip-updates/${userId}/${tripId}/${randomUUID()}.${extension}`;
    const uploadUrl = await getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
        ContentLength: sizeBytes,
      }),
      { expiresIn: 300 },
    );
    return {
      uploadUrl,
      storageKey: key,
      expiresIn: 300,
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(sizeBytes),
      },
    };
  }

  async assertTripUpdatePhoto(
    key: string,
    userId: string,
    tripId: string,
  ): Promise<void> {
    const prefix = `trip-updates/${userId}/${tripId}/`;
    if (!key.startsWith(prefix) || key.includes('..')) {
      throw new BadRequestException('Invalid trip update photo reference');
    }

    let object;
    try {
      object = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    } catch (error) {
      if (
        error instanceof Error &&
        (error.name === 'NotFound' ||
          ('$metadata' in error &&
            typeof error.$metadata === 'object' &&
            error.$metadata !== null &&
            'httpStatusCode' in error.$metadata &&
            error.$metadata.httpStatusCode === 404))
      ) {
        throw new NotFoundException('Uploaded trip update photo was not found');
      }
      throw error;
    }

    if (
      !object.ContentLength ||
      object.ContentLength > MAX_RECEIPT_SIZE ||
      !object.ContentType ||
      !TRIP_UPDATE_TYPES[object.ContentType]
    ) {
      throw new BadRequestException('Uploaded trip update photo is invalid');
    }
  }

  async createTripUpdateDownloadUrl(key: string): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn: 300 },
    );
  }

  async createDriverDocumentUploadUrl(
    driverId: string,
    contentType: string,
    sizeBytes: number,
  ) {
    const extension = DRIVER_DOCUMENT_TYPES[contentType];

    if (!extension) {
      throw new BadRequestException('Unsupported driver document file type');
    }

    if (
      !Number.isInteger(sizeBytes) ||
      sizeBytes < 1 ||
      sizeBytes > MAX_RECEIPT_SIZE
    ) {
      throw new BadRequestException(
        'Document must be between 1 byte and 10 MB',
      );
    }

    const key = `driver-documents/${driverId}/${randomUUID()}.${extension}`;
    const uploadUrl = await getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
        ContentLength: sizeBytes,
      }),
      { expiresIn: 300 },
    );

    return {
      uploadUrl,
      storageKey: key,
      expiresIn: 300,
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(sizeBytes),
      },
    };
  }

  async assertDriverDocumentObject(
    key: string,
    driverId: string,
    contentType: string,
    sizeBytes: number,
  ): Promise<void> {
    const prefix = `driver-documents/${driverId}/`;

    if (!key.startsWith(prefix) || key.includes('..')) {
      throw new BadRequestException('Invalid driver document reference');
    }

    let object;
    try {
      object = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    } catch (error) {
      if (
        error instanceof Error &&
        (error.name === 'NotFound' ||
          ('$metadata' in error &&
            typeof error.$metadata === 'object' &&
            error.$metadata !== null &&
            'httpStatusCode' in error.$metadata &&
            error.$metadata.httpStatusCode === 404))
      ) {
        throw new NotFoundException('Uploaded driver document was not found');
      }
      throw error;
    }

    if (object.ContentLength !== sizeBytes) {
      throw new BadRequestException('Uploaded document size does not match');
    }

    if (
      object.ContentLength < 1 ||
      object.ContentLength > MAX_RECEIPT_SIZE ||
      object.ContentType !== contentType ||
      !DRIVER_DOCUMENT_TYPES[object.ContentType]
    ) {
      throw new BadRequestException('Uploaded driver document is invalid');
    }
  }

  async createDriverDocumentDownloadUrl(key: string): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn: 300 },
    );
  }

  /** Server-side upload of a small public asset (e.g. organisation logo). */
  async putTripPod(
    tripId: string,
    uploaderId: string,
    file: { buffer: Buffer; mimetype: string; size: number },
  ): Promise<string> {
    const extension = RECEIPT_TYPES[file.mimetype];
    if (!extension) {
      throw new BadRequestException('POD must be a PDF, JPEG, PNG or WebP');
    }
    if (file.size > MAX_RECEIPT_SIZE) {
      throw new BadRequestException('POD must be 10 MB or smaller');
    }

    const key = `trip-pod/${tripId}/${uploaderId}/${randomUUID()}.${extension}`;
    await this.putObject(key, file.buffer, file.mimetype);
    return key;
  }

  async putObject(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  async createObjectDownloadUrl(key: string, expiresIn = 3600): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn },
    );
  }
}
