import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProduces,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
type Response = { setHeader(name: string, value: string): unknown };
type Uploaded = { originalname: string; mimetype: string; buffer: Buffer };
import { OriginGuard, SessionAuthGuard, type AuthRequest } from '../identity/session-auth.guard';
import { EhrService } from './ehr.service';
import {
  EncounterInput,
  FormularyList,
  GrantInput,
  IdResult,
  NoteInput,
  PrescriptionInput,
  RecordList,
  RecordResult,
  VitalInput,
  VitalList,
} from './ehr.dto';

@ApiTags('ehr')
@Controller('ehr')
@UseGuards(SessionAuthGuard)
export class EhrController {
  constructor(private readonly ehr: EhrService) {}

  @Post('encounters')
  @UseGuards(OriginGuard)
  @ApiCreatedResponse({ type: IdResult })
  encounter(
    @Req() req: AuthRequest,
    @Headers('idempotency-key') key: string,
    @Body() body: EncounterInput
  ) {
    return this.ehr.encounter(req.principal!, key, body.consultationId);
  }
  @Get('treating')
  @ApiOkResponse({ type: RecordList })
  treating(@Req() req: AuthRequest) {
    return this.ehr.treating(req.principal!);
  }

  @Get('assigned')
  @ApiOkResponse({ type: RecordList })
  assigned(@Req() req: AuthRequest) {
    return this.ehr.assigned(req.principal!);
  }

  @Get('records')
  @ApiOkResponse({ type: RecordList })
  list(@Req() req: AuthRequest) {
    return this.ehr.list(req.principal!);
  }

  @Get('encounters/:id')
  @ApiOkResponse({ type: RecordResult })
  record(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.ehr.record(req.principal!, id);
  }

  @Get('encounters/:id/vitals')
  @ApiOkResponse({ type: VitalList })
  vitals(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.ehr.vitals(req.principal!, id);
  }

  @Post('encounters/:id/notes')
  @UseGuards(OriginGuard)
  @ApiCreatedResponse({ type: IdResult })
  note(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string,
    @Body() body: NoteInput
  ) {
    return this.ehr.note(req.principal!, id, key, body.content, body.kind ?? 'note');
  }
  @Post('encounters/:id/vitals')
  @UseGuards(OriginGuard)
  @ApiCreatedResponse({ type: IdResult })
  vital(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string,
    @Body() body: VitalInput
  ) {
    return this.ehr.vital(req.principal!, id, key, {
      measurement: body.measurement,
      value: body.value,
      unit: body.unit,
    });
  }
  @Post('encounters/:id/prescriptions')
  @UseGuards(OriginGuard)
  @ApiCreatedResponse({ type: IdResult })
  prescribe(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string,
    @Body() body: PrescriptionInput
  ) {
    return this.ehr.prescribe(req.principal!, id, key, body.items, body.instructions ?? '');
  }
  @Post('encounters/:id/nurse-grants')
  @UseGuards(OriginGuard)
  @ApiCreatedResponse({ type: IdResult })
  grant(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string,
    @Body() body: GrantInput
  ) {
    return this.ehr.grant(req.principal!, id, key, body.nurseId, false);
  }
  @Post('encounters/:id/nurse-grants/revoke')
  @UseGuards(OriginGuard)
  @ApiCreatedResponse({ type: IdResult })
  revoke(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string,
    @Body() body: GrantInput
  ) {
    return this.ehr.grant(req.principal!, id, key, body.nurseId, true);
  }
  @Post('encounters/:id/attachments')
  @UseGuards(OriginGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5_000_000, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiCreatedResponse({ type: IdResult })
  attach(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string,
    @UploadedFile() file?: Uploaded
  ) {
    if (!file) throw new BadRequestException('File required');
    return this.ehr.attach(req.principal!, id, key, {
      name: file.originalname,
      contentType: file.mimetype,
      bytes: file.buffer,
    });
  }
  @Get('encounters/:id/attachments/:attachmentId')
  @ApiProduces('application/octet-stream')
  async attachment(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Res({ passthrough: true }) res: Response
  ) {
    const file = await this.ehr.attachment(req.principal!, id, attachmentId);
    res.setHeader(
      'Content-Disposition',
      "attachment; filename*=UTF-8''" + encodeURIComponent(file.name)
    );
    res.setHeader('Cache-Control', 'no-store');
    return new StreamableFile(file.bytes, { type: file.contentType });
  }
  @Get('encounters/:id/prescriptions/:prescriptionId/pdf')
  @ApiProduces('application/pdf')
  async pdf(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('prescriptionId', ParseUUIDPipe) prescriptionId: string,
    @Res({ passthrough: true }) res: Response
  ) {
    const bytes = await this.ehr.pdf(req.principal!, id, prescriptionId);
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="prescription-' + prescriptionId + '.pdf"'
    );
    res.setHeader('Cache-Control', 'no-store');
    return new StreamableFile(bytes, { type: 'application/pdf' });
  }
  @Get('formulary')
  @ApiQuery({ name: 'q', required: false })
  @ApiOkResponse({ type: FormularyList })
  formulary(@Req() req: AuthRequest, @Query('q') q = '') {
    return this.ehr.formulary(req.principal!, String(q).slice(0, 100));
  }
}
