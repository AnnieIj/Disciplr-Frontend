import { type ChangeEvent, type CSSProperties, type DragEvent, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Field } from './Field'
import { Text } from './Text'
import { useT } from '../i18n'
import { normalizeEvidenceUrl } from '../utils/url'
import { FILE_SIGNATURE_MISMATCH_CODE, validateFileSignature } from '../utils/fileSignature'

type EvidenceUploadStatus = 'empty' | 'invalid' | 'valid'

const ACCEPTED_FILE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
  'video/mp4',
  'video/webm',
]

const ACCEPTED_FILE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.pdf', '.txt', '.mp4', '.webm']

interface EvidenceUploadProps {
  id?: string
  label?: string
  value?: string
  required?: boolean
  onChange?: (evidenceUrl: string | undefined) => void
  onSubmit?: (evidenceUrl: string) => void
  onFileSelect?: (file: File) => void
  acceptedFileTypes?: string[]
  /** Maximum allowed file size in bytes. Defaults to 50 MB. */
  maxFileSizeBytes?: number
}

/** Default maximum file size: 50 MB */
const DEFAULT_MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024

export function EvidenceUpload({
  id,
  label,
  value = '',
  required = false,
  onChange,
  onSubmit,
  onFileSelect,
  acceptedFileTypes = ACCEPTED_FILE_TYPES,
  maxFileSizeBytes = DEFAULT_MAX_FILE_SIZE_BYTES,
}: EvidenceUploadProps) {
  const t = useT()
  const generatedId = useId()
  const fieldId = id || `evidence-upload-${generatedId}`
  const resolvedLabel = label ?? t('createVault.evidence.defaultLabel')
  const [rawValue, setRawValue] = useState(value)
  const [touched, setTouched] = useState(false)
  const [isDragOver, setIsDragOver] = useState(false)
  const [dragError, setDragError] = useState<string | undefined>(undefined)
  const [droppedFile, setDroppedFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const validationTokenRef = useRef(0)

  const normalizedUrl = useMemo(() => normalizeEvidenceUrl(rawValue), [rawValue])
  const hasInput = rawValue.trim().length > 0
  const status: EvidenceUploadStatus = !hasInput ? 'empty' : normalizedUrl ? 'valid' : 'invalid'
  const error = touched && status === 'invalid'
    ? t('createVault.evidence.invalidUrl')
    : undefined

  useEffect(() => {
    setRawValue(value)
  }, [value])

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value
    const nextUrl = normalizeEvidenceUrl(nextValue)

    validationTokenRef.current += 1
    setRawValue(nextValue)
    setDroppedFile(null)
    setDragError(undefined)
    onChange?.(nextUrl ?? undefined)
  }

  const handleSubmit = () => {
    setTouched(true)

    if (normalizedUrl) {
      onSubmit?.(normalizedUrl)
    }
  }

  const processFile = async (file: File) => {
    const token = ++validationTokenRef.current
    const effectiveTypes = acceptedFileTypes

    if (!effectiveTypes.includes(file.type)) {
      setDragError(
        t('createVault.evidence.error.invalidType', {
          types: ACCEPTED_FILE_EXTENSIONS.join(', '),
        })
      )
      setDroppedFile(null)
      return
    }

    if (file.size > maxFileSizeBytes) {
      const limitMb = (maxFileSizeBytes / (1024 * 1024)).toFixed(0)
      const fileMb = (file.size / (1024 * 1024)).toFixed(1)
      setDragError(
        t('createVault.evidence.error.tooLarge', { fileMb, limitMb })
      )
      setDroppedFile(null)
      return
    }

    try {
      const validation = await validateFileSignature(file)
      if (token !== validationTokenRef.current) {
        return
      }
      if (!validation.valid) {
        const errorCode = validation.errorCode ?? FILE_SIGNATURE_MISMATCH_CODE
        setDragError(t(`createVault.evidence.error.${errorCode}`))
        setDroppedFile(null)
        return
      }
    } catch {
      if (token !== validationTokenRef.current) {
        return
      }
      setDragError(t(`createVault.evidence.error.${FILE_SIGNATURE_MISMATCH_CODE}`))
      setDroppedFile(null)
      return
    }

    setDragError(undefined)
    setDroppedFile(file)
    onFileSelect?.(file)
  }

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragOver(true)
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragOver(true)
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (!event.currentTarget.contains(event.relatedTarget as Node)) {
      setIsDragOver(false)
    }
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragOver(false)

    const files = event.dataTransfer.files
    if (files.length === 0) return

    if (files.length > 1) {
      validationTokenRef.current += 1
      setDroppedFile(null)
      setDragError(t('createVault.evidence.error.multipleFiles'))
      return
    }

    void processFile(files[0])
  }

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files
    if (!files || files.length === 0) return
    void processFile(files[0])
    event.target.value = ''
  }

  const handleBrowseClick = () => {
    fileInputRef.current?.click()
  }

  const handleRemoveFile = () => {
    validationTokenRef.current += 1
    setDroppedFile(null)
    setDragError(undefined)
  }

  const dropZoneStyles: CSSProperties = {
    border: `2px dashed ${isDragOver ? 'var(--accent)' : dragError ? 'var(--danger)' : 'var(--border)'}`,
    borderRadius: 'var(--radius)',
    padding: 'var(--spacing-4)',
    textAlign: 'center' as const,
    background: isDragOver ? 'var(--surface-raised)' : 'var(--surface)',
    transition: 'border-color 0.15s ease, background 0.15s ease',
    cursor: 'pointer',
  }

  return (
    <div
      data-status={status}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--spacing-2)',
      }}
    >
      <Field
        id={fieldId}
        label={resolvedLabel}
        type="url"
        inputMode="url"
        value={rawValue}
        onChange={handleChange}
        onBlur={() => setTouched(true)}
        placeholder="https://github.com/org/repo/pull/42"
        required={required}
        error={error}
        hint={status === 'empty' ? t('createVault.evidence.hint') : undefined}
      />
      {status === 'valid' && normalizedUrl && (
        <Text
          role="caption"
          as="span"
          style={{
            color: 'var(--success)',
          }}
        >
          {t('createVault.evidence.linkAccepted', { url: normalizedUrl })}
        </Text>
      )}

      {onFileSelect && (
        <>
          <div
            data-testid="evidence-drop-zone"
            aria-label={t('createVault.evidence.dropZoneAria')}
            role="button"
            tabIndex={0}
            aria-dropeffect="copy"
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={handleBrowseClick}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                handleBrowseClick()
              }
            }}
            style={dropZoneStyles}
          >
            {isDragOver ? (
              <Text role="caption" as="span" style={{ color: 'var(--accent)' }}>
                {t('createVault.evidence.dropToAttach')}
              </Text>
            ) : droppedFile ? (
              <Text role="caption" as="span" style={{ color: 'var(--success)' }}>
                {t('createVault.evidence.fileAttached', { name: droppedFile.name })}
              </Text>
            ) : (
              <Text role="caption" as="span" style={{ color: 'var(--muted)' }}>
                {t('createVault.evidence.dragAndDropPrefix')}{' '}
                <span style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
                  {t('createVault.evidence.browse')}
                </span>
                <br />
                {t('createVault.evidence.acceptedTypes', {
                  types: ACCEPTED_FILE_EXTENSIONS.join(', '),
                })}
                <br />
                {t('createVault.evidence.maxSize', {
                  size: (maxFileSizeBytes / (1024 * 1024)).toFixed(0),
                })}
              </Text>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_FILE_EXTENSIONS.join(',')}
            onChange={handleFileInputChange}
            aria-hidden="true"
            tabIndex={-1}
            style={{ display: 'none' }}
          />

          {dragError && (
            <Text
              role="caption"
              as="span"
              style={{ color: 'var(--danger)' }}
              data-testid="drag-error"
            >
              {dragError}
            </Text>
          )}

          {droppedFile && (
            <button
              type="button"
              onClick={handleRemoveFile}
              style={{
                alignSelf: 'flex-start',
                background: 'transparent',
                border: 'none',
                color: 'var(--muted)',
                cursor: 'pointer',
                fontSize: '0.875rem',
                padding: 0,
                textDecoration: 'underline',
              }}
            >
              {t('createVault.evidence.removeFile')}
            </button>
          )}
        </>
      )}

      {onSubmit && (
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!normalizedUrl}
          style={{
            alignSelf: 'flex-start',
            background: normalizedUrl ? 'var(--accent)' : 'var(--surface-raised)',
            border: 'var(--border-width-1) solid var(--border)',
            borderRadius: 'var(--radius)',
            color: normalizedUrl ? 'var(--bg)' : 'var(--muted)',
            cursor: normalizedUrl ? 'pointer' : 'not-allowed',
            fontWeight: 600,
            minHeight: 'var(--touch-target)',
            padding: 'var(--spacing-2) var(--spacing-4)',
          }}
        >
          {t('createVault.evidence.attachEvidence')}
        </button>
      )}
    </div>
  )
}
